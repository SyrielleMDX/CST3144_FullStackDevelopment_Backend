require("dotenv").config({ path: "./config.env" });

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const { MongoClient, ObjectId } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_PREFIX + 
            process.env.MONGODB_USERNAME + ":" +
            process.env.MONGODB_PASSWORD +
            process.env.MONGODB_URL;

const client = new MongoClient(MONGODB_URI);
let db;

app.use(cors());
app.use(express.json());

// logger middleware
app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));

// static file middleware for lessons and teachers images
app.use('/images', express.static(path.join(__dirname, 'images')));
app.use('/images', (req, res) => {
    res.status(404).json({ error: 'Image not found' });
});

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

function isValidId(id) {
    return ObjectId.isValid(id) && String(id).length === 24;
}

app.get('/', (req, res) => {
    res.json({ message: 'Welcome to Wonderly API' });
});

// get all matching lessons
app.get('/lessons', async (req, res) => {
    try {
        const filter = {};
        if (req.query.teacherId) {
            if (!isValidId(req.query.teacherId)) {
                return res.status(400).json({ error: 'Invalid teacherId' });
            }
            filter.teacherId = new ObjectId(req.query.teacherId);
        }

        let lessons = await db.collection('lesson').find(filter).toArray();

        // search functionality
        const text = (req.query.search || '').trim().toLowerCase();
        if (text) {
            lessons = lessons.filter(function (lesson) {
                return [
                    lesson.topic, 
                    lesson.title, 
                    lesson.location, 
                    String(lesson.price), 
                    String(lesson.space)
                ].some(function (field) { 
                    return field.toLowerCase().includes(text); 
                });
            });
        }

        res.json(lessons);
    } catch (err) {
        console.error('Error fetching lessons:', err);
        res.status(500).json({ error: 'Failed to fetch lessons' });
    }
});

app.get('/lessons/:id', async (req, res) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Invalid lesson id' });
        }
        const lesson = await db.collection('lesson').findOne({ _id: new ObjectId(req.params.id) });
        if (!lesson) {
            return res.status(404).json({ error: 'Lesson not found' });
        }
        res.json(lesson);
    } catch (err) {
        console.error('Error fetching lesson:', err);
        res.status(500).json({ error: 'Failed to fetch lesson' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}/`);
});