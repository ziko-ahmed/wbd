const express = require('express');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const fs = require('fs');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

const app = express();
const SECRET_KEY = 'MY_SUPER_SECRET_KEY';
const DATA_FILE = './data.json';

// Helper functions for reading and writing data
function readData(){
    let data;
    if(!fs.existsSync(DATA_FILE)){
        data = {
            users: [{id: 1, username: 'admin', password: 'password', role: 'admin'}],
            products: [],
            orders: []
        };
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
    } else {
        data = JSON.parse(fs.readFileSync(DATA_FILE));
    }
    if(!data.products) data.products = [];
    if(!data.orders) data.orders = [];
    return data;
}

function writeData(data){
    return fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Initialize db
readData();

// ==========================================
// THE 4 REQUIRED MIDDLEWARES
// ==========================================

// 1. CORS Middleware
app.use(cors());

// 2. JSON Parsing Middleware
app.use(express.json());

// 3. Multer Middleware
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({storage});
if(!fs.existsSync('./uploads')){ fs.mkdirSync('./uploads'); }

// 4. JWT Authentication Middleware
const verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if(!token){ return res.status(403).send("A token is required for Authentication"); }
    try{
        const decoded = jwt.verify(token.split(" ")[1], SECRET_KEY);
        req.user = decoded;
    } catch(err){
        return res.status(401).send("Invalid Token");
    }
    return next();
};

// ==========================================
// SWAGGER CONFIGURATION
// ==========================================
const swaggerOptions = {
    definition: {
        openapi: '3.0.0',
        info: { title: 'E-commerce API', version: '1.0.0' },
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                }
            }
        },
        security: [{
            bearerAuth: []
        }]
    },
    apis: ['./*.js'] // Tells swagger to look for comments in any .js file in this folder
};
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerJsdoc(swaggerOptions)));


// ==========================================
// AUTHENTICATION ROUTE
// ==========================================

/**
 * @swagger
 * /login:
 *   post:
 *     summary: Authenticate user and get JWT token
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid Credentials
 */
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const data = readData();
    const user = data.users.find(u => u.username === username && u.password === password);
    if(user){
        const token = jwt.sign({username: user.username, role: user.role}, SECRET_KEY, {expiresIn: '1h'});
        res.json({ token });
    } else {
        return res.status(401).send("Invalid Credentials");
    }
});

/**
 * @swagger
 * /uploads:
 *   post:
 *     summary: Upload a product image
 *     security: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               productImage:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Image uploaded successfully
 */
app.post('/uploads', upload.single('productImage'), (req, res) => {
    res.json({filename: req.file.filename});
});


// ==========================================
// 1. INVENTORY MODULE (PRODUCTS)
// ==========================================

/**
 * @swagger
 * /products:
 *   post:
 *     summary: Create a new product
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               price:
 *                 type: number
 *               stock:
 *                 type: number
 *     responses:
 *       201:
 *         description: Product created
 */
app.post('/products', verifyToken, (req, res) => {
    const data = readData();
    const product = {id: Date.now(), ...req.body};
    data.products.push(product);
    writeData(data);
    res.status(201).json(product);
});

/**
 * @swagger
 * /products:
 *   get:
 *     summary: Retrieve all products
 *     security: [] 
 *     responses:
 *       200:
 *         description: A list of products
 */
app.get('/products', (req, res) => {
    const data = readData();
    res.json(data.products);
});

/**
 * @swagger
 * /products/{id}:
 *   put:
 *     summary: Update a product
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Updated product
 *       404:
 *         description: Product not found
 */
app.put('/products/:id', verifyToken, (req, res) => {
    const data = readData();
    const index = data.products.findIndex(p => p.id == req.params.id);
    if(index > -1){
        data.products[index] = {...data.products[index], ...req.body};
        writeData(data);
        res.json(data.products[index]);
    } else {
        res.status(404).send('Product Not Found');
    }
});

/**
 * @swagger
 * /products/{id}:
 *   delete:
 *     summary: Delete a product
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Product deleted
 */
app.delete('/products/:id', verifyToken, (req, res) => {
    const data = readData();
    data.products = data.products.filter(p => p.id != req.params.id);
    writeData(data);
    res.send("Product deleted");
});


// ==========================================
// 2. ORDER BOOKING MODULE
// ==========================================

/**
 * @swagger
 * /orders:
 *   post:
 *     summary: Create a new order
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               productId:
 *                 type: string
 *               quantity:
 *                 type: number
 *     responses:
 *       201:
 *         description: Order created
 */
app.post('/orders', verifyToken, (req, res) => {
    const data = readData();
    const order = {id: Date.now(), username: req.user.username, ...req.body};
    data.orders.push(order);
    writeData(data);
    res.status(201).json(order);
});

/**
 * @swagger
 * /orders:
 *   get:
 *     summary: Retrieve the logged-in user's orders
 *     responses:
 *       200:
 *         description: A list of orders
 */
app.get('/orders', verifyToken, (req, res) => {
    const data = readData();
    const userOrders = data.orders.filter(o => o.username === req.user.username);
    res.json(userOrders);
});

/**
 * @swagger
 * /orders/{id}:
 *   put:
 *     summary: Update an order
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Updated order
 *       404:
 *         description: Order not found
 */
app.put('/orders/:id', verifyToken, (req, res) => {
    const data = readData();
    const index = data.orders.findIndex(o => o.id == req.params.id);
    if(index > -1){
        data.orders[index] = {...data.orders[index], ...req.body};
        writeData(data);
        res.json(data.orders[index]);
    } else {
        res.status(404).send("Order Not Found");
    }
});

/**
 * @swagger
 * /orders/{id}:
 *   delete:
 *     summary: Cancel an order
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Order Cancelled
 */
app.delete('/orders/:id', verifyToken, (req, res) => {
    const data = readData();
    data.orders = data.orders.filter(o => o.id != req.params.id);
    writeData(data);
    res.send("Order Cancelled");
});

app.listen(3000, () => console.log('E-commerce API Running on port 3000'));