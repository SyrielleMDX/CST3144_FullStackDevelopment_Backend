const express = require('express');
const app = express();
const PORT = 3000;
const cors = require('cors');
const morgan = require('morgan');

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.json({ message: 'Welcome to Wonderly API' });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}/`);
});