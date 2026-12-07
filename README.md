# Baseball IQ Tutor

## Features

- Account signup and signin
- Password hashing with bcrypt
- Session-based authentication stored in MongoDB
- Protected dashboard
- Baseball explanations from Google Gemini
- MLB season statistics for hitting and pitching
- Questions about players, positions, statistics, and seasons
- Recent quiz scores saved per user in MongoDB

## Technologies

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js and Express
- Database: MongoDB Atlas
- Authentication: `express-session`, `connect-mongo`, `bcryptjs`
- AI model: Google Gemini (`gemini-3.5-flash-lite`) through the `@google/genai` package
- Baseball data: MLB Stats API

## Run the App Locally

You have to install the dependencies(from the project folder):

Run the command: 

```bash
    npm install
```
However, if powershell block npm, the run:

```bash    
    npm.cmd install
```

You have to create a .env file in the project root. Your .env file will include (remember this is local only)

```
MONGODB_URI=your_mongodb_connection_string
SESSION_SECRET=your_session_secret
GEMINI_API_KEY=your_gemini_api_key
```
Please keep these keys private and safe, do not upload it to Github. Add your .env file to .gitignore.

To run the app locally, you first have to be in the project's main folder(baseball-iq-tutor). Then in the terminal run the command

```bash
    node server/server.js
```
After running the command, follow the link in your browser:

    http://localhost:3000/

## APIs

I used two APIs for the project. The first one was Google Gemini. It's the one that is required for the project. I also used MLB Stats API. My project is quite specific and I need to provide the correct information for the project. MLB Stats API provides MLB season statistics. To be honest it was quite a challenge because the Gemini API didn't have the information of the last two MLB seasons(2025 & 2026). That's another reason why I also used the MLB Stats API. 

### Requirements

- Node.js
- A MongoDB Atlas connection string
- A Gemini API key


## Database

I used MongoDB for the database, there are three collections in the database.

- users:
    - username
    - usernameLower
    - email
    - passwordHash (stores a hashed password and not the original password)
    - createdAt

- sessions:
    - The sessions are managed by connect-mongo. This is very important because it is used to keep signed-in users authenticated. 

- quizAttempts: 
    - userId
    - topic
    - score
    - total
    - createdAt

## Main Routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Checks whether the server is running |
| GET | `/app` | Serves the protected dashboard |
| GET | `/quiz` | Serves the protected quiz page |
| POST | `/api/auth/signup` | Creates an account |
| POST | `/api/auth/signin` | Signs in a user |
| GET | `/api/auth/me` | Returns the signed-in user's account details |
| POST | `/api/auth/logout` | Ends the user's session |
| POST | `/api/tutor/ask` | Sends a baseball question to the tutor |
| POST | `/api/quiz/generate` | Generates a quiz |
| POST | `/api/quiz/submit` | Scores a quiz and saves the attempt |
| GET | `/api/quiz/history` | Returns the user's recent quiz attempts |

## Deployment 

App URL: https://baseball-iq-tutor.onrender.com/

## Project Structure

```text
baseball-iq-tutor/
├── public/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   ├── dashboard.js
│   │   ├── quiz.js
│   │   ├── signin.js
│   │   └── signup.js
│   ├── index.html
│   ├── signin.html
│   └── signup.html
├── server/
│   ├── private/
│   │   ├── dashboard.html
│   │   └── quiz.html
│   └── server.js
├── .env
├── .gitignore
├── package.json
└── README.md