require("dotenv").config({ path: "./config.env" });

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const cors = require('cors');
const { MongoClient, ObjectId } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_PREFIX + 
            process.env.MONGODB_USERNAME + ":" +
            process.env.MONGODB_PASSWORD +
            process.env.MONGODB_URL;

const client = new MongoClient(MONGODB_URI);
let db;

app.use(cors());
app.use(express.json());

// Connect to MongoDB 
async function connectToMongoDB() {
    try {
        await client.connect();
        db = client.db(process.env.DB_NAME || "afterclass_booking");
        console.log('You successfully connected to MongoDB');
    } catch (err) {
        console.error('MongoDB connection error:', err);
    }
}
connectToMongoDB();

app.get('/', (req, res) => {
    res.json({ message: 'Welcome to Wonderly API' });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}/`);
});