// Load environment variables from the .env file
require('dotenv').config();

// Imports the packages needed for the server 
// including Express, MongoDB, bcryptjs, express-session, connect-mongo, and GoogleGenAI
const express = require('express');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const { GoogleGenAI } = require('@google/genai');

// Creates an Express application 
// and sets the port, MongoDB URI, session secret, Gemini API key, and database name from environment variables
const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;
const SESSION_SECRET = process.env.SESSION_SECRET;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const DATABASE_NAME = 'baseball-iq-tutor';

// Checks if the required environment variables are set, and if not, logs an error message and exits the process
if (!MONGODB_URI || !SESSION_SECRET || !GEMINI_API_KEY) {
    console.error(
        'MONGODB_URI, SESSION_SECRET, or GEMINI_API_KEY is missing from the .env file.'
    );
    process.exit(1);
}

// Sets up the MongoDB client and connects to the database 
// and initializes the GoogleGenAI client with the Gemini API key
const client = new MongoClient(MONGODB_URI);
const clientPromise = client.connect();
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
// Gives the AI guidance for answering baseball questions accurately and clearly, using MLB records as the factual source for player statistics
const TUTOR_INSTRUCTIONS = `
You are Baseball IQ Tutor, a friendly baseball teacher.
Use supplied MLB records as the factual source for player statistics.
If a requested fact is missing, say you cannot verify it. Do not invent statistics.
Write in plain text; do not use Markdown or asterisks for bold or italics.

When explaining statistics:
- A home run lets the batter score by touching all four bases. It can go over the fence or be an inside-the-park home run.
- OBP measures how often a batter reaches base by hit, walk, or hit by pitch. Reaching on an error or fielder's choice is not counted.
- OPS is on-base percentage plus slugging percentage.
- ERA is earned runs allowed per nine innings pitched.
- WHIP is hits plus walks allowed per inning pitched.
- Strikeouts are batters the pitcher strikes out.
Only explain a statistic when it helps answer the question.
`;

// Configures the Express application to trust the first proxy, parse JSON request bodies, and serve static files from the public directory
app.set('trust proxy', 1);
app.use(express.json());
// Makes files in the public folder available to browsers, such as HTML, CSS, and JavaScript files
app.use(express.static(path.join(__dirname, '..', 'public')));

// Configures the session middleware to use MongoDB for storing session data, with settings for cookie security and expiration
app.use(
    session({
        name: 'baseball.sid',
        secret: SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        store: MongoStore.create({
            clientPromise,
            dbName: DATABASE_NAME
        }),
        cookie: {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: 24 * 60 * 60 * 1000
        }
    })
);

// Middleware function that checks if the user is logged in before allowing access to certain routes.
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        // If the request is for an API route, respond with a 401 status and a JSON message.
        if (req.originalUrl.startsWith('/api/')) {
            return res.status(401).json({ message: 'Please sign in first.' });
        }

        return res.redirect('/signin.html');
    }

    // If the user is logged in, call the next middleware function in the stack.
    next();
}

// Serves the dashboard.html file when the user accesses the /app route, but only if they are logged in.
app.get('/app', requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, 'private', 'dashboard.html'));
});

// Serves the quiz.html file when the user accesses the /quiz route, but only if they are logged in.
app.get('/quiz', requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, 'private', 'quiz.html'));
});

// Provides a health check endpoint that returns a JSON response indicating that the server is running.
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        message: 'Baseball IQ Tutor server is running'
    });
});

// Creates a new user account when the user submits the signup form, after validating the input and hashing the password.
app.post('/api/auth/signup', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // Checks that all required fields are provided and are of the correct type, returning a 400 status with an error message if not.
        if (
            typeof username !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !username.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: 'Username, email, and password are required.'
            });
        }

        // Trims the username and normalizes the email for storage
        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        // Allows usernames containing letters, numbers, and underscores between 3 and 20 characters long
        if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
            return res.status(400).json({
                message:
                    'Username must be 3-20 letters, numbers, or underscores.'
            });
        }

        // Validates the email format using a regular expression, 
        // returning a 400 status with an error message if the email is invalid
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                message: 'Enter a valid email address.'
            });
        }

        // Requires the password to be at least 8 characters long, 
        // returning a 400 status with an error message if the password is too short
        if (password.length < 8) {
            return res.status(400).json({
                message: 'Password must be at least 8 characters.'
            });
        }

        // Gets the user collection and hashes the password before saving it
        const users = app.locals.db.collection('users');
        const passwordHash = await bcrypt.hash(password, 12);

        // Inserts the new user into the MongoDB database, 
        // returning a 201 status with a success message if successful
        await users.insertOne({
            username: cleanUsername,
            usernameLower: cleanUsername.toLowerCase(),
            email: cleanEmail,
            passwordHash,
            createdAt: new Date()
        });

        // Confirms that the account was created successfully and informs the user that they can now sign in
        res.status(201).json({
            message: 'Account created, you can now sign in.'
        });
    } catch (error) {
        // Handles duplicate username or email errors
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'That username or email is already registered.'
            });
        }

        // Logs any other errors to the console and returns a 500 status with a generic error message
        console.error('Signup failed:', error);
        res.status(500).json({ message: 'Could not create the account.' });
    }
});

// Signs in an existing user by checking their credentials against the database, 
// and starts a session if successful.
app.post('/api/auth/signin', async (req, res) => {
    try {
        // Gets the submitted sign-in fields
        const { email, password } = req.body;

        // Checks that the email and password are provided and are of the correct type, 
        // returning a 400 status with an error message if not.
        if (typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({
                message: 'Email and password are required.'
            });
        }

        // Finds the account using the normalized email
        const users = app.locals.db.collection('users');
        const user = await users.findOne({
            email: email.trim().toLowerCase()
        });

        // If the user is not found or the password does not match, return a 401 status with an error message
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({
                message: 'Email or password is incorrect.'
            });
        }

        // If the credentials are valid, regenerate the session to prevent session fixation attacks
        req.session.regenerate((error) => {
            if (error) {
                return res.status(500).json({
                    message: 'Could not start your session.'
                });
            }

            // Saves the sign-in user's ID in the session and returns a success message along with the username
            req.session.userId = user._id.toString();

            res.json({
                message: 'Signed in successfully.',
                username: user.username
            });
        });
    } catch (error) {
        // Logs any other errors to the console 
        // and returns a 500 status with a generic error message
        console.error('Signin failed:', error);
        res.status(500).json({ message: 'Could not sign in.' });
    }
});

// Returns information about the currently signed-in user, 
// or a 401 status if the user is not signed in.
app.get('/api/auth/me', async (req, res) => {
    if (!req.session.userId || !ObjectId.isValid(req.session.userId)) {
        return res.status(401).json({ message: 'You are not signed in.' });
    }

    try {
        // Looks up the user's account in MongoDB using the user ID stored in the session
        const user = await app.locals.db.collection('users').findOne({
            _id: new ObjectId(req.session.userId)
        });

        // If the user is not found, return a 401 status with an error message
        if (!user) {
            return res.status(401).json({ message: 'You are not signed in.' });
        }

        // Returns only the account details needed by the client
        res.json({
            username: user.username,
            email: user.email
        });
    } catch (error) {
        // Logs any other errors to the console 
        // and returns a 500 status with a generic error message
        console.error('Could not load account:', error);
        res.status(500).json({ message: 'Could not load your account.' });
    }
});

// Ends the user's session 
// and clears the session cookie, returning a success message if successful.
app.post('/api/auth/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({ message: 'Could not sign out.' });
        }

        // Clears the session cookie from the browser and returns a success message
        res.clearCookie('baseball.sid');
        res.json({ message: 'Signed out.' });
    });
});

// Lists the topics available for quiz generation, which are 
// "Rules", "Strategy", and "Statistics".
const QUIZ_TOPICS = ['Rules', 'Strategy', 'Statistics'];

app.post('/api/quiz/generate', requireLogin, async (req, res) => {
    try {
        // Reads and validates the selected quiz topic
        const topic = req.body?.topic;

        if (!QUIZ_TOPICS.includes(topic)) {
            return res.status(400).json({
                message: 'Choose Rules, Strategy, or Statistics.'
            });
        }

        // Asks Gemini to generate a ten-question multiple-choice baseball quiz about the selected topic,
        const response = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: `Create a ten-question multiple-choice baseball quiz about: ${topic}.`,
            system_instruction: `
You create accurate educational baseball quizzes.

Return only valid JSON with this exact shape:
{
  "questions": [
    {
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Briefly explain why the answer is correct."
    }
  ]
}

Requirements:
- Create exactly ten questions.
- Each question must have exactly four answer options.
- correctAnswer must be an integer from 0 to 3, matching the correct option's position.
- Keep questions focused on stable baseball rules, strategy, or statistics concepts.
- Do not ask about current-season stats or recent results.
- Make sure each explanation supports the correct answer.
- Do not include Markdown or text outside the JSON.
`
        });

        // Removes optional Markdown code fences from the response and parses the JSON to extract the quiz questions
        const jsonText = response.output_text
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/, '');

        const quiz = JSON.parse(jsonText);

        // Checks that the quiz has the correct structure and content, 
        // returning a 502 status with an error message if not
        const validQuiz =
            Array.isArray(quiz.questions) &&
            quiz.questions.length === 10 &&
            quiz.questions.every((question) =>
                typeof question.question === 'string' &&
                Array.isArray(question.options) &&
                question.options.length === 4 &&
                question.options.every((option) => typeof option === 'string') &&
                Number.isInteger(question.correctAnswer) &&
                question.correctAnswer >= 0 &&
                question.correctAnswer <= 3 &&
                typeof question.explanation === 'string'
            );

        if (!validQuiz) {
            throw new Error('Gemini returned an invalid quiz format.');
        }

        // Keep the answer key on the server until the user submits.
        req.session.activeQuiz = {
            topic,
            questions: quiz.questions
        };

        // sends the quiz questions to the client, excluding the correct answers and explanations
        res.json({
            topic,
            questions: quiz.questions.map(({ question, options }) => ({
                question,
                options
            }))
        });
    } catch (error) {
        // Logs the generation error to the console and returns a 502 status with a generic error message
        console.error('Quiz generation failed:', error.message);
        res.status(502).json({
            message: 'Could not generate a quiz right now. Please try again.'
        });
    }
});

// Scores the user's submitted quiz answers, 
// saves the results to the database, 
// and returns the score and detailed results to the client.
app.post('/api/quiz/submit', requireLogin, async (req, res) => {
    try {
        const activeQuiz = req.session.activeQuiz;
        const answers = req.body?.answers;

        // Requires the user to generate a quiz before submitting answers, 
        // returning a 400 status with an error message if not
        if (!activeQuiz) {
            return res.status(400).json({
                message: 'Generate a quiz before submitted answers.'
            });
        }

        // Checks that one integer answer was submitted for each question
        if (
            !Array.isArray(answers) || 
            answers.length !== activeQuiz.questions.length || 
            answers.some((answer) => !Number.isInteger(answer))
        ) {
            return res.status(400).json({
                message: 'Submit one answer for each question.'
            });
        }

        // Tracks the number of correct answers.
        let score = 0;

        // Compares the user's submitted answers to the correct answers (answer key)
        const results = activeQuiz.questions.map((question, index) => {
            const selectedAnswer = answers[index];
            const isCorrect = selectedAnswer === question.correctAnswer;

            if (isCorrect) score += 1;

            // Builds the results detail for this question, 
            // including the question text, answer options, the user's selected answer, the correct answer, whether the user's answer was correct, and an explanation of the correct answer
            return {
                question: question.question, 
                options: question.options, 
                selectedAnswer, 
                correctAnswer: question.correctAnswer, 
                isCorrect, 
                explanation: question.explanation
            };
        });

        // Records when the quiz attempt was completed and saves the quiz attempt to the database,
        // including the user ID, quiz topic, score, total number of questions, and the timestamp of when the quiz was completed
        const createdAt = new Date();

        await app.locals.db.collection('quizAttempts').insertOne({
            userId: req.session.userId, 
            topic: activeQuiz.topic, 
            score, 
            total: activeQuiz.questions.length, 
            createdAt
        });

        // Removes the answer ket from the session after scoring the quiz
        delete req.session.activeQuiz;

        // Returns the score, total number of questions, and question results to the browser, 
        // including the user's selected answers, the correct answers, and explanations for each question
        res.json({
            score, 
            total: activeQuiz.questions.length, 
            results
        });
    } catch (error) {
        // Logs the error and reports that the result could not be saved, 
        // returning a 500 status with an error message
        console.error('Could not save quiz score:', error.message);
        res.status(500).json({
            message: 'Could not save your quiz result. Please try again.'
        });
    }
});

// Returns the signed-in user's ten most recent quiz attempts, 
// including the topic, score, total number of questions, and the timestamp of when each quiz was completed.
app.get('/api/quiz/history', requireLogin, async (req, res) => {
    try {
        const attempts = await app.locals.db
            .collection('quizAttempts')
            // retrieves only the fields needed for the quiz history, excluding the MongoDB _id field
            .find(
                { userId: req.session.userId }, 
                { projection: {_id: 0, topic: 1, score: 1, total: 1, createdAt: 1 } }
            )
            // Sorts the quiz attempts in descending order by the createdAt timestamp, so the most recent attempts are first
            .sort({ createdAt: -1 })
            .limit(10)
            .toArray();
        res.json({ attempts });
    } catch (error) {
        // Logs the error and reports that the quiz history could not be loaded, 
        // returning a 500 status with an error message
        console.error('Could not load quiz history:', error.message);
        res.status(500).json({
            message: 'Could not load your quiz history.'
        });
    }
});

// Fetches the MLB season stats for hitting or pitching, handling pagination to retrieve all available records, 
// and returns an array of splits for the specified season and group.
async function fetchSeasonStats(season, group) {
    // Validates that the group parameter is either "hitting" or "pitching", 
    // throwing an error if not
    if (!['hitting', 'pitching'].includes(group)) {
        throw new Error('Group must be hitting or pitching.');
    }

    // The MLB stats API limits the number of records returned in a single request, so we fetch in batches of 1000 until all records are retrieved.
    const limit = 1000;
    const allSplits = [];
    let offset = 0;
    let totalSplits = Infinity;

    // Loops until all splits for the specified season and group have been fetched,
    // making a new request for each batch of records and appending the results to the allSplits array.
    while (offset < totalSplits) {
        const url = new URL('https://statsapi.mlb.com/api/v1/stats');
        url.search = new URLSearchParams({
            stats: 'season',
            group,
            season: String(season),
            sportIds: '1',
            playerPool: 'ALL',
            limit: String(limit),
            offset: String(offset)
        });

        const response = await fetch(url);

        // Validates the API response and throws an error if the request fails
        if (!response.ok) {
            throw new Error(`MLB stats request failed: ${response.status}`);
        }

        const data = await response.json();
        const statGroup = data.stats?.[0];
        const splits = statGroup?.splits || [];

        // Stops if the response cotain no more records
        if (splits.length === 0) {
            break;
        }

        // Adds this page of records and updates the pagination values
        allSplits.push(...splits);
        offset += splits.length;
        totalSplits = Number(statGroup.totalSplits) || offset;
    }

    return allSplits;
}

// Removes common Markdown formatting from the tutor's answer, 
// such as bold and italic markers, while keeping bullet points readable, and returns the cleaned-up answer text.
function formatTutorAnswer(answer) {
    return String(answer || '')
        .replace(/\*\*(.*?)\*\*/g, '$1') // Removes bold markers
        .replace(/\*(.*?)\*/g, '$1') // Removes italic markers
        .replace(/__(.*?)__/g, '$1') // Remove alternative bold markers
        .replace(/^\s*[-*]\s+/gm, '• ') // keep bullets readable
        .trim();
}

// Handles the user's question submission to the tutor using MLB records and Gemini, 
// sending the question to the server and displaying the tutor's response or an error message.
app.post('/api/tutor/ask', requireLogin, async (req, res) => {
    try {
        // Trims the question if the request contains a string, or sets it to an empty string if not
        const question =
            typeof req.body?.question === 'string'
                ? req.body.question.trim()
                : '';

        // Validates that the question is not empty
        if (!question) {
            return res.status(400).json({
                message: 'Enter a baseball question.'
            });
        }

        // Validates that the question is not too long
        if (question.length > 1000) {
            return res.status(400).json({
                message: 'Keep your question under 1,000 characters.'
            });
        }

        // Use years named in the question.
        // If no year is named, use the latest two seasons.
        const yearsInQuestion = [
            ...new Set(question.match(/\b20\d{2}\b/g) || [])
        ].map(Number);

        const currentYear = new Date().getFullYear();
        const seasons =
            yearsInQuestion.length > 0
                ? yearsInQuestion
                : [currentYear - 1, currentYear];

        // Download full hitting and pitching records for each requested season.
        const seasonRecords = await Promise.all(
            seasons.map(async (season) => {
                const [hitting, pitching] = await Promise.all([
                    fetchSeasonStats(season, 'hitting'),
                    fetchSeasonStats(season, 'pitching')
                ]);

                return [
                    ...hitting.map((split) => ({
                        season,
                        group: 'hitting',
                        split
                    })),
                    ...pitching.map((split) => ({
                        season,
                        group: 'pitching',
                        split
                    }))
                ];
            })
        );

        const records = seasonRecords.flat();

        // Give Gemini the available field names so it can map the question
        // to the fields returned by MLB.
        const availableFields = {
            hitting: [
                ...new Set(
                    records
                        .filter((record) => record.group === 'hitting')
                        .flatMap((record) =>
                            Object.keys(record.split.stat || {})
                        )
                )
            ],
            pitching: [
                ...new Set(
                    records
                        .filter((record) => record.group === 'pitching')
                        .flatMap((record) =>
                            Object.keys(record.split.stat || {})
                        )
                )
            ]
        };

        // Ask Gemini to turn the question intoa structured plan for looking up the data in the MLB records.
        const planResponse = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: JSON.stringify({
                question,
                seasons,
                availableFields
            }),
            system_instruction: `
You convert a baseball statistics question into a data lookup plan.
Return only valid JSON. Do not include Markdown or explanation.

Use exactly this shape:
{
  "intent": "leader" or "player" or "general",
  "groups": ["hitting"] or ["pitching"] or ["hitting", "pitching"],
  "metricKeys": [],
  "playerNames": [],
  "teamName": null,
  "position": null,
  "sortDirection": "desc" or "asc",
  "resultCount": 1
}

Choose metricKeys only from the matching availableFields.
Use the exact spelling and capitalization of each field.
For questions about a player's statistics, use intent "player".
For questions asking who led or had the most of a statistic, use intent "leader".
For baseball rules or general questions without a statistics lookup, use intent "general".
For best ERA or best WHIP, use sortDirection "asc".
For most/count/highest questions, use sortDirection "desc".
Include all player names, teams, positions, and statistics requested.
`
        });

        // Removes optional Markdown code fences from the response and parses the JSON to extract the plan for looking up the data in the MLB records
        const planText = planResponse.output_text
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/, '');

        const plan = JSON.parse(planText);

        // General baseball questions can go straight to the tutor.
        if (plan.intent === 'general') {
            const interaction = await ai.interactions.create({
                model: 'gemini-3.5-flash-lite',
                input: question,
                system_instruction:
                    'You are Baseball IQ Tutor. Explain baseball clearly. Do not invent current statistics.'
            });

            return res.json({ answer: formatTutorAnswer(interaction.output_text) });
        }

        // Normalize strings for comparison by converting to lowercase, replacing non-alphanumeric characters with spaces, and trimming whitespace.
        const normalize = (value) =>
            String(value || '')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, ' ')
                .trim();

        // Uses the groups selected by Gemini with both groups as a fallback.
        const requestedGroups = Array.isArray(plan.groups)
            ? plan.groups.filter((group) =>
                  ['hitting', 'pitching'].includes(group)
              )
            : ['hitting', 'pitching'];
        
        // Gets the requested metrics and player names from the plan, normalizing them for comparison and filtering out any empty values.    
        const requestedMetrics = Array.isArray(plan.metricKeys)
            ? plan.metricKeys
            : [];
            
        const requestedPlayers = Array.isArray(plan.playerNames)
            ? plan.playerNames.map(normalize).filter(Boolean)
            : [];

        // Filters the MLB records to find those that match the requested groups, player names, team name, and position specified in the plan.
        let matchingRecords = records.filter((record) => {
            if (!requestedGroups.includes(record.group)) {
                return false;
            }

            const playerName = normalize(record.split.player?.fullName);
            const teamName = normalize(record.split.team?.name);
            const positionName = normalize(record.split.position?.name);

            if (
                requestedPlayers.length > 0 &&
                !requestedPlayers.some(
                    (name) =>
                        playerName.includes(name) ||
                        name.includes(playerName)
                )
            ) {
                return false;
            }

            if (
                plan.teamName &&
                !teamName.includes(normalize(plan.teamName))
            ) {
                return false;
            }

            if (
                plan.position &&
                !positionName.includes(normalize(plan.position))
            ) {
                return false;
            }

            return true;
        });

        let verifiedData;

        // For leader questions, sort matching records by the requested metric(s) and return the top results, limiting the number of results to a maximum of 20. For player or position questions, include the matching stat fields for each record, limiting the number of records to a maximum of 30.
        if (plan.intent === 'leader' && requestedMetrics.length > 0) {
            // Limit the number of results to a maximum of 20, with a minimum of 1.
            const resultCount = Math.min(
                Math.max(Number(plan.resultCount) || 1, 1),
                20
            );

            // For each requested metric, find the matching records that have a value for that metric, sort them by the metric value in the specified direction, and return the top results.
            verifiedData = requestedMetrics.map((metricKey) => {
                const availableRows = matchingRecords
                    .filter((record) =>
                        Object.prototype.hasOwnProperty.call(
                            record.split.stat || {},
                            metricKey
                        )
                    )
                    .map((record) => ({
                        season: record.season,
                        group: record.group,
                        player: record.split.player?.fullName,
                        team: record.split.team?.name,
                        position: record.split.position?.name,
                        value: record.split.stat[metricKey],
                        metricKey
                    }))
                    .filter((row) => Number.isFinite(Number(row.value)));

                availableRows.sort((a, b) =>
                    plan.sortDirection === 'asc'
                        ? Number(a.value) - Number(b.value)
                        : Number(b.value) - Number(a.value)
                );

                return {
                    metricKey,
                    results: availableRows.slice(0, resultCount)
                };
            });
        } else {
            // For a named player or position, include the matching stat fields.
            verifiedData = matchingRecords.slice(0, 30).map((record) => {
                const allStats = record.split.stat || {};
                const selectedStats =
                    requestedMetrics.length > 0
                        ? Object.fromEntries(
                              requestedMetrics
                                  .filter((key) =>
                                      Object.prototype.hasOwnProperty.call(
                                          allStats,
                                          key
                                      )
                                  )
                                  .map((key) => [key, allStats[key]])
                          )
                        : allStats;

                return {
                    season: record.season,
                    group: record.group,
                    player: record.split.player?.fullName,
                    team: record.split.team?.name,
                    position: record.split.position?.name,
                    stats: selectedStats
                };
            });
        }

        // If no matching MLB records were found for the user's question, 
        // return a message indicating that no results were found and suggest including more specific details in the question.
        if (verifiedData.length === 0) {
            return res.json({
                answer:
                    'I could not find matching MLB records for that question. Try including the player, position, statistic, or season.'
            });
        }

        // Asks Gemini to answer the user's question using only the verified MLB data, 
        // providing explanations in plain language when useful, and returning the answer in a clear format.
        const interaction = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: `
Answer the user's baseball question using only the verified MLB data below.
Explain the statistic in plain language when useful.
Do not add statistics that are not in the data.

Verified MLB data:
${JSON.stringify(verifiedData)}

User question:
${question}
`,
            system_instruction: TUTOR_INSTRUCTIONS
        });

        // Sends the tutor's answer back to the client, 
        // formatting it to remove any Markdown or unnecessary formatting.
        res.json({ answer: formatTutorAnswer(interaction.output_text) });
    } catch (error) {
        console.error('Tutor request failed:', error.message);
        res.status(502).json({
            message: 'The tutor could not answer right now. Please try again.'
        });
    }
});

// Connects to the MongoDB database, sets up unique indexes for the users collection, and starts the Express server listening for incoming requests on the specified port.
async function startServer() {
    try {
        // Waits for the MongoDB client to connect and selecets the project database.
        await clientPromise;
        app.locals.db = client.db(DATABASE_NAME);

        // Creates unique indexes on the email and usernameLower fields in the users collection to prevent duplicate accounts and ensure efficient lookups.
        const users = app.locals.db.collection('users');
        await users.createIndex({ email: 1 }, { unique: true });
        await users.createIndex({ usernameLower: 1 }, { unique: true });

        console.log(`Connected to MongoDB database: ${DATABASE_NAME}`);

        // Starts listening for requests on the configured port
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });
    } catch (error) {
        // Logs startup errors to the console and exits the process with a non-zero status code, 
        // indicating that the server could not start successfully.
        console.error('Could not start the server:', error.message);
        process.exit(1);
    }
}

// Starts the application server after successfully connecting to the MongoDB database and setting up the necessary indexes for the users collection. 
// If the server fails to start, it logs the error and exits the process with a non-zero status code.
startServer();