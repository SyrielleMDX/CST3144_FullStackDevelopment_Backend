# CST3144 - Express.js Backend

This is the backend for Wonderly, an after-school lessons booking app. It provides the API for lessons, teachers, bookings, user accounts and reviews.

- **Live API:** [https://m01026956-backend.onrender.com](https://m01026956-backend.onrender.com)
- **Live app (GitHub Pages):** [https://syriellemdx.github.io/CST3144_FullStackDevelopment_Frontend/](https://syriellemdx.github.io/CST3144_FullStackDevelopment_Frontend/)
- **Frontend repo:** [https://github.com/SyrielleMDX/CST3144_FullStackDevelopment_Frontend](https://github.com/SyrielleMDX/CST3144_FullStackDevelopment_Frontend)



## Technologies

- Node.js
- Express
- MongoDB Atlas
- bcrypt
- cors
- morgan
- dotenv



## Project Structure

```
CST3144_FullStackDevelopment_Backend/
├── images/
├── package-lock.json
├── package.json
├── README.md
└── server.js
```



## Running locally

To run the backend on your computer, install the dependencies:

```bash
npm install
```

Create a `config.env` file in the project root with the following variables:

```
PORT=3000
MONGODB_PREFIX=<e.g. mongodb+srv://>
MONGODB_USERNAME=<username>
MONGODB_PASSWORD=<password>
MONGODB_URL=<e.g. @cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority>
DB_NAME=afterclass_booking
```

Replace the example values with your MongoDB Atlas connection details.

Start the server:

```bash
node server.js
```

The API will be available at `http://localhost:3000`.

The live API is available at `https://m01026956-backend.onrender.com`.



## Collections

- `lesson`
- `teacher`
- `order`
- `user`
- `review`



## API Routes

| Method | Route                    | Description                                             |
| ------ | ------------------------ | ------------------------------------------------------- |
| GET    | `/lessons`             | All lessons (optional `?search=` and `?teacherId=`) |
| GET    | `/lessons/:id`         | One lesson                                              |
| PUT    | `/lessons/:id`         | Update lesson attributes (e.g. `space`)               |
| GET    | `/teachers`            | All teachers                                            |
| GET    | `/teachers/:id`        | One teacher with their lessons                          |
| GET    | `/enrolment/:lessonid` | Number of places booked for a lesson                    |
| POST   | `/orders`              | Create an order (guests allowed)                        |
| GET    | `/orders/mine`         | Logged-in user's bookings                               |
| POST   | `/auth/signup`         | Create an account                                       |
| POST   | `/auth/login`          | Log in, returns a token                                 |
| GET    | `/auth/me`             | Current user                                            |
| PUT    | `/auth/me`             | Update profile                                          |
| GET    | `/reviews/summary`     | Average rating and count per lesson                     |
| GET    | `/reviews/mine`        | Logged-in user's reviews                                |
| GET    | `/reviews/:lessonId`   | Reviews for a lesson                                    |
| POST   | `/reviews`             | Add or update a review (booked lessons only)            |
| GET    | `/images/<file>`       | Static lesson and teacher images                        |

Protected routes expect the header `Authorization: Bearer <token>`.



## Notes

- A logger middleware (morgan) logs every request.
- Missing images return a JSON 404 response.
- Unknown routes return `{ "error": "Route not found" }`.
