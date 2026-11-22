require("dotenv").config({ path: "./config.env" });

const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { MongoClient, ObjectId } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_PREFIX + 
            process.env.MONGODB_USERNAME + ":" +
            process.env.MONGODB_PASSWORD +
            process.env.MONGODB_URL;

const client = new MongoClient(MONGODB_URI);
let db;

// regular expressions 
const nameRegex = /^[A-Za-z ]+$/;
const phoneRegex = /^[0-9]+$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

// to find logged in user
async function getLoggedInUser(req) {
    const header = req.headers.authorization;
    if (!header) 
        return null;
    const token = header.replace('Bearer ', '');
    return await db.collection('user').findOne({ token: token });
}

// remove password/token from user object
function removePrivateFields(user) {
    delete user.password;
    delete user.token;
    return user;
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

// retrieve a specific lesson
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

// update attribute of a lesson
app.put('/lessons/:id', async (req, res) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Invalid lesson id' });
        }

        // fields that can be updated
        const allowed = [
            'title', 'topic', 'location', 'price', 'space', 'icon', 
            'image', 'description', 'ageMin', 'ageMax', 'previewType', 
            'traits', 'highlights', 'teacherId'
        ];

        const changes = {};
        allowed.forEach(function (field) {
            if (req.body[field] !== undefined) {
                changes[field] = req.body[field];
            }
        });

        if (Object.keys(changes).length === 0) {
            return res.status(400).json({ error: 'Nothing to update' });
        }

        for (const field of ['price', 'space', 'ageMin', 'ageMax']) {
            if (changes[field] !== undefined && (!Number.isInteger(changes[field]) || changes[field] < 0)) {
                return res.status(400).json({ error: field + ' must be a whole number of 0 or more' });
            }
        }

        // check if teacherId is valid
        if (changes.teacherId) {
            if (!isValidId(changes.teacherId)) {
                return res.status(400).json({ error: 'Invalid teacherId' });
            }
            changes.teacherId = new ObjectId(changes.teacherId);
        }

        const id = new ObjectId(req.params.id);
        const result = await db.collection('lesson').updateOne({ _id: id }, { $set: changes });
        
        if (result.matchedCount === 0) {
            return res.status(404).json({ error: 'Lesson not found' });
        }

        const updated = await db.collection('lesson').findOne({ _id: id });
        res.json(updated);

    } catch (err) {
        console.error('Error updating lesson:', err);
        res.status(500).json({ error: 'Failed to update lesson' });
    }
});

// get all teachers
app.get('/teachers', async (req, res) => {
    try {
        const teachers = await db.collection('teacher').find({}).toArray();
        res.json(teachers);
    } catch (err) {
        console.error('Error fetching teachers:', err);
        res.status(500).json({ error: 'Failed to fetch teachers' });
    }
});

// find teachers and their allocated lessons
app.get('/teachers/:id', async (req, res) => {
    try {
        if (!isValidId(req.params.id)) {
            return res.status(400).json({ error: 'Invalid teacher id' });
        }

        const id = new ObjectId(req.params.id);
        const teacher = await db.collection('teacher').findOne({ _id: id });
        
        if (!teacher) {
            return res.status(404).json({ error: 'Teacher not found' });
        }

        teacher.lessons = await db.collection('lesson').find({ teacherId: id }).toArray();
        res.json(teacher);

    } catch (err) {
        console.error('Error fetching teacher:', err);
        res.status(500).json({ error: 'Failed to fetch teacher' });
    }
});

// number of classes booked for each lesson
app.get('/enrolment/:lessonid', async (req, res) => {
    try {
        if (!isValidId(req.params.lessonid)) {
            return res.status(400).json({ error: 'Invalid lesson id' });
        }

        const lessonId = new ObjectId(req.params.lessonid);
        const lesson = await db.collection('lesson').findOne({ _id: lessonId });
        if (!lesson) {
            return res.status(404).json({ error: 'Lesson not found' });
        }

        const orders = await db.collection('order').find({ 'items.lessonId': lessonId }).toArray();
        
        let enrolled = 0;
        orders.forEach(function (order) {
            order.items.forEach(function (item) {
                if (item.lessonId.equals(lessonId)) {
                    enrolled += item.quantity;
                }
            });
        });

        res.json({ lessonId: lessonId, enrolled: enrolled });

    } catch (err) {
        console.error('Error fetching enrolment:', err);
        res.status(500).json({ error: 'Failed to fetch enrolment' });
    }
});

// create an order
app.post('/orders', async (req, res) => {
    try {
        const { name, phone, items } = req.body;

        // validate formats
        if (!nameRegex.test(name || '')) {
            return res.status(400).json({ error: 'Name must contain letters only' });
        }
        if (!phoneRegex.test(phone || '')) {
            return res.status(400).json({ error: 'Phone must contain numbers only' });
        }
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Your cart is empty' });
        }

        let total = 0;
        const orderItems = [];
        const currentSpaces = {};

        for (const item of items) {
            if (!isValidId(item.lessonId) || !Number.isInteger(item.quantity) || item.quantity < 1) {
                return res.status(400).json({ error: 'Invalid lesson or quantity' });
            }

            // find lesson to book
            const lesson = await db.collection('lesson').findOne({ _id: new ObjectId(item.lessonId) });
            if (!lesson) {
                return res.status(404).json({ error: 'One of the lessons no longer exists' });
            }

            // check if there are still spaces
            if (lesson.space < item.quantity) {
                return res.status(409).json({ error: 'Not enough spaces left for ' + lesson.title });
            }

            total += lesson.price * item.quantity;
            currentSpaces[lesson._id.toString()] = lesson.space;
            orderItems.push({ 
                lessonId: lesson._id, 
                quantity: item.quantity, 
                priceAtPurchase: lesson.price 
            });
        }

        const user = await getLoggedInUser(req); // null when customer is a guest
        const order = {
            name: name,
            phone: phone,
            items: orderItems,
            total: total,
            userId: user ? user._id : null,
            createdAt: new Date()
        };

        const result = await db.collection('order').insertOne(order);
        res.status(201).json(
            Object.assign({}, order, { 
                _id: result.insertedId, 
                currentSpaces: currentSpaces 
            }));
    
    } catch (err) {
        console.error('Error saving order:', err);
        res.status(500).json({ error: 'Failed to save order' });
    }
});

// booking history
app.get('/orders/mine', async (req, res) => {
    try {
        const user = await getLoggedInUser(req);
        if (!user) {
            return res.status(401).json({ error: 'Please log in first' });
        }

        const orders = await db.collection('order').find({ userId: user._id }).sort({ createdAt: -1 }).toArray();
        res.json(orders);

    } catch (err) {
        console.error('Error fetching orders:', err);
        res.status(500).json({ error: 'Failed to fetch orders' });
    }
});

// signing up
app.post('/auth/signup', async (req, res) => {
    try {
        const { name, email, phone, password, role, age } = req.body;

        // validate formats
        if (!nameRegex.test(name || '')) {
            return res.status(400).json({ error: 'Name must contain letters only' });
        }
        if (!emailRegex.test(email || '')) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }
        if (phone && !phoneRegex.test(phone)) {
            return res.status(400).json({ error: 'Phone must contain numbers only' });
        }
        if (!password || password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }
        if (role !== 'parent' && role !== 'student') {
            return res.status(400).json({ error: 'Please choose parent or student' });
        }

        let ageNumber = null;
        
        if (age) {
            ageNumber = Number(age);
            if (!Number.isInteger(ageNumber) || ageNumber < 6 || ageNumber > 18) {
                return res.status(400).json({ error: 'Age must be a whole number from 6 to 18' });
            }
        }

        const emailLower = email.trim().toLowerCase();

        // check if email already exists
        const existing = await db.collection('user').findOne({ email: emailLower });
        if (existing) {
            return res.status(409).json({ error: 'An account with this email already exists' });
        }

        const token = crypto.randomUUID(); // to identify login
        const user = {
            name: name,
            email: emailLower,
            phone: phone || '',
            role: role,
            age: ageNumber,
            password: await bcrypt.hash(password, 10),
            token: token,
            createdAt: new Date()
        };

        const result = await db.collection('user').insertOne(user);
        user._id = result.insertedId;

        res.status(201).json({ 
            user: removePrivateFields(user), 
            token: token 
        });

    } catch (err) {
        console.error('Error signing up:', err);
        res.status(500).json({ error: 'Failed to create the account' });
    }
});

// logging in
app.post('/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await db.collection('user').findOne({ email: String(email || '').trim().toLowerCase() });
        
        // check if password matches
        const passwordIsCorrect = user && await bcrypt.compare(String(password || ''), user.password);
        
        if (!passwordIsCorrect) {
            return res.status(401).json({ error: 'Incorrect email or password' });
        }

        // use token to identify user
        const token = user.token || crypto.randomUUID();
        await db.collection('user').updateOne(
            { _id: user._id }, 
            { $set: { token: token } }
        );
        
        res.json({ 
            user: removePrivateFields(user), 
            token: token 
        });
        
    } catch (err) {
        console.error('Error logging in:', err);
        res.status(500).json({ error: 'Failed to log in' });
    }
});

// get current user
app.get('/auth/me', async (req, res) => {
    try {
        const user = await getLoggedInUser(req);
        if (!user) {
            return res.status(401).json({ error: 'Please log in first' });
        }
        res.json(removePrivateFields(user));
    } catch (err) {
        console.error('Error fetching profile:', err);
        res.status(500).json({ error: 'Failed to fetch the profile' });
    }
});

// update user profile
app.put('/auth/me', async (req, res) => {
    try {
        const user = await getLoggedInUser(req);
        if (!user) {
            return res.status(401).json({ error: 'Please log in first' });
        }
        const { name, phone, age } = req.body;
        if (!nameRegex.test(name || '')) {
            return res.status(400).json({ error: 'Name must contain letters only' });
        }
        if (phone && !phoneRegex.test(phone)) {
            return res.status(400).json({ error: 'Phone must contain numbers only' });
        }
        let ageNumber = null;
        if (age) {
            ageNumber = Number(age);
            if (!Number.isInteger(ageNumber) || ageNumber < 6 || ageNumber > 18) {
                return res.status(400).json({ error: 'Age must be a whole number from 6 to 18' });
            }
        }

        // update new info on user's profile
        await db.collection('user').updateOne(
            { _id: user._id }, 
            { $set: { 
                name: name, 
                phone: phone || '', 
                age: ageNumber 
                } 
            }
        );

        const updated = await db.collection('user').findOne({ _id: user._id });
        res.json(removePrivateFields(updated));

    } catch (err) {
        console.error('Error updating profile:', err);
        res.status(500).json({ error: 'Failed to update the profile' });
    }
});

// summary of reviews
app.get('/reviews/summary', async (req, res) => {
    try {
        const reviews = await db.collection('review').find({}).toArray();
        const totals = {};

        reviews.forEach(function (review) {
            const id = review.lessonId.toString();
            if (!totals[id]) {
                totals[id] = { sum: 0, count: 0 };
            }
            totals[id].sum += review.rating;
            totals[id].count++;
        });

        const summary = {};
        Object.keys(totals).forEach(function (id) {
            summary[id] = { 
                average: totals[id].sum / totals[id].count, 
                count: totals[id].count 
            };
        });
        res.json(summary);
    } catch (err) {
        console.error('Error fetching rating summary:', err);
        res.status(500).json({ error: 'Failed to fetch ratings' });
    }
});

// reviews for logged in user
app.get('/reviews/mine', async (req, res) => {
    try {
        const user = await getLoggedInUser(req);
        if (!user) {
            return res.json([]);
        }
        const reviews = await db.collection('review').find({ userId: user._id }).toArray();
        res.json(reviews);
    } catch (err) {
        console.error('Error fetching my reviews:', err);
        res.status(500).json({ error: 'Failed to fetch your reviews' });
    }
});

// all reviews for a specific lesson
app.get('/reviews/:lessonId', async (req, res) => {
    try {
        if (!isValidId(req.params.lessonId)) {
            return res.status(400).json({ error: 'Invalid lesson id' });
        }
        const reviews = await db.collection('review')
            .find({ lessonId: new ObjectId(req.params.lessonId) }).sort({ createdAt: -1 }).toArray();
        res.json(reviews);
    } catch (err) {
        console.error('Error fetching reviews:', err);
        res.status(500).json({ error: 'Failed to fetch reviews' });
    }
});

// add a review
app.post('/reviews', async (req, res) => {
    try {
        const user = await getLoggedInUser(req);
        if (!user) {
            return res.status(401).json({ error: 'Please log in first' });
        }
        const { lessonId, rating, comment } = req.body;
        if (!isValidId(lessonId)) {
            return res.status(400).json({ error: 'Invalid lesson id' });
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ error: 'Please choose a rating from 1 to 5 stars' });
        }
        const text = String(comment || '').trim();
        if (text.length > 400) {
            return res.status(400).json({ error: 'Reviews can be up to 400 characters' });
        }

        const lessonObjectId = new ObjectId(lessonId);
        const booked = await db.collection('order').findOne({ userId: user._id, 'items.lessonId': lessonObjectId });
        
        // check if class is booked
        if (!booked) {
            return res.status(403).json({ error: 'You can only review classes you have booked' });
        }

        // name for the review
        const parts = user.name.split(' ');
        const shownName = parts.length > 1 ? parts[0] + ' ' + parts[parts.length - 1][0].toUpperCase() + '.' : parts[0];

        const filter = { userId: user._id, lessonId: lessonObjectId };
        const existing = await db.collection('review').findOne(filter);
        if (existing) {
            await db.collection('review').updateOne(
                filter, 
                { $set: { 
                    rating: rating, 
                    comment: text, 
                    createdAt: new Date() 
                    } 
                }
            );
        } else {
            await db.collection('review').insertOne({
                lessonId: lessonObjectId,
                userId: user._id,
                name: shownName,
                role: user.role === 'parent' ? 'Parent' : 'Student',
                rating: rating,
                comment: text,
                createdAt: new Date()
            });
        }
        const saved = await db.collection('review').findOne(filter);
        res.json(saved);
    } catch (err) {
        console.error('Error saving review:', err);
        res.status(500).json({ error: 'Failed to save the review' });
    }
});

app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}/`);
});