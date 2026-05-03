const express = require('express');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const fs = require('fs');

const app = express();
const SECRET_KEY = 'MY_SUPER_SECRET_KEY';
const DATA_FILE = './data.json';

// helper function to read the data
function readData(){
    if(!fs.existsSync(DATA_FILE)){
        fs.writeFileSync(DATA_FILE, JSON.stringify({
            users: [{id: 1, username: 'admin', password: 'password', role: 'admin'}],
            trips: [],
            bookings: []
        }, null, 2));
    }
    return JSON.parse(fs.readFileSync(DATA_FILE));
}

// helper function to write the data
function writeData(data){
    return fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// initializing the db
readData();

// CORS Middleware (allows react frontend to communicate with express)
app.use(cors());

// JSON Parsing Middleware
app.use(express.json());

// Multer Middleware
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});

const upload = multer({storage});

if(!fs.existsSync('./uploads')){
    fs.mkdirSync('./uploads');
}

// JWT Authentication Middleware
const verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if(!token){
        return res.status(403).send("A token is required for Authentication");
    }
    try{
        const decoded = jwt.verify(token.split(" ")[1], SECRET_KEY);
        req.user = decoded;
    }
    catch(err){
        return res.status(401).send("Invalid Token");
    }
    return next();
};

// Login Route
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const data = readData();

    const user = data.users.find(u => u.username === username && u.password === password);
    if(user){
        const token = jwt.sign({username: user.username, role: user.role}, SECRET_KEY, {expiresIn: '1h'});
        res.json(token);
    }
    else{
        return res.status(401).send("Invalid Credentials");
    }
});

// File upload route
app.post('/uploads', upload.single('tripImage'), (req, res) => {
    res.json({filename: req.file.filename});
});

// Create Trip
app.post('/trips', verifyToken, (req, res) => {
    const data = readData();
    const trip = {id: Date.now(), ...req.body};
    data.trips.push(trip);
    writeData(data);
    res.status(201).json(trip);
});

// Read Trips
app.get('/trips', (req, res) => {
    const data = readData();
    res.json(data.trips);
});

// Update Trip
app.put('/trips/:id', verifyToken, (req, res) => {
    const data = readData();
    const index = data.trips.findIndex(t => t.id == req.params.id);
    if(index > -1){
        data.trips[index] = {...data.trips[index], ...req.body};
        writeData(data);
        res.json(data.trips[index]);
    }
    else{
        res.status(404).send('Trip Not Found');
    }
});

// Delete Trip
app.delete('/trips/:id', verifyToken, (req, res) => {
    const data = readData();
    data.trips = data.trips.filter(t => t.id != req.params.id);
    writeData(data);
    res.send("Trip deleted");
});

// Create Booking
app.post('/bookings', verifyToken, (req, res) => {
    const data = readData();
    const booking = {id: Date.now(), username: req.user.username, ...req.body};
    data.bookings.push(booking);
    writeData(data);
    res.status(201).json(booking);
});

// Read Bookings
app.get('/bookings', verifyToken, (req, res) => {
    const data = readData();
    const userBookings = data.bookings.filter(b => b.username === req.user.username);
    res.json(userBookings);
});

// Update Booking
app.put('/bookings/:id', verifyToken, (req, res) => {
    const data = readData();
    const index = data.bookings.findIndex(b => b.id == req.params.id);
    if(index > -1){
        data.bookings[index] = {...data.bookings[index], ...req.body};
        writeData(data);
        res.json(data.bookings[index]);
    }
    else{
        res.status(404).send("Booking Not Found");
    }
});

// Delete Booking
app.delete('/bookings/:id', verifyToken, (req, res) => {
    const data = readData();
    data.bookings = data.bookings.filter(b => b.id != req.params.id);
    writeData(data);
    res.send("Booking Cancelled");
});

app.listen(3000, () => console.log('Travel API Running on port 3000 http://localhost:3000'));