// Gets the forms and page elements used by the quiz.
const setupForm = document.querySelector('#quiz-setup');
const quizForm = document.querySelector('#quiz-form');
const questionsContainer = document.querySelector('#quiz-questions');
const message = document.querySelector('#quiz-message');
const resultsSection = document.querySelector('#quiz-results');
const resultsContent = document.querySelector('#results-content');
const generateButton = document.querySelector('#generate-button');
const historyContent = document.querySelector('#history-content');
const historyMessage = document.querySelector('#history-message');

// Stores the questions for the quiz currently displayed.
let currentQuestions = [];

// Sends a POST request with JSON data and returns the server's JSON response.
async function postJson(url, body) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || 'Something went wrong.');
    }

    return data;
}

// Displays a status or error message on the page.
function showMessage(text) {
    message.textContent = text;
}

// Creates and displays the quiz questions and answer choices.
function renderQuestions(questions) {
    questionsContainer.replaceChildren();

    questions.forEach((question, questionIndex) => {
        const fieldset = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = `${questionIndex + 1}. ${question.question}`;
        fieldset.append(legend);

        // Adds a required radio button for each answer option.
        question.options.forEach((option, optionIndex) => {
            const label = document.createElement('label');
            const input = document.createElement('input');

            input.type = 'radio';
            input.name = `question-${questionIndex}`;
            input.value = optionIndex;
            input.required = true;

            label.append(input, document.createTextNode(` ${option}`));
            fieldset.append(label, document.createElement('br'));
        });

        questionsContainer.append(fieldset);
    });
}

// Displays the score, answer feedback, and explanations after submission.
function renderResults(data) {
    resultsContent.replaceChildren();

    // Shows the user's total score.
    const score = document.createElement('p');
    score.textContent = `You scored ${data.score} out of ${data.total}.`;
    resultsContent.append(score);

    // Creates a result section for each question.
    data.results.forEach((result, index) => {
        const article = document.createElement('article');
        const heading = document.createElement('h3');
        const answer = document.createElement('p');
        const explanation = document.createElement('p');

        heading.textContent = `${index + 1}. ${result.question}`;

        const correctOption = result.options[result.correctAnswer];
        answer.textContent = result.isCorrect
            ? `Correct! ${correctOption}`
            : `Not quite. The correct answer is: ${correctOption}`;

        // Adds a style class so correct and incorrect feedback look different.
        answer.classList.add(
            'quiz-answer',
            result.isCorrect ? 'quiz-answer-correct' : 'quiz-answer-incorrect'
        );

        explanation.textContent = result.explanation;
        explanation.classList.add('quiz-explanation');

        article.append(heading, answer, explanation);
        resultsContent.append(article);
    });

    resultsSection.hidden = false;
}

// Generates a quiz when the user submits the setup form.
setupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage('Generating your quiz...');
    generateButton.disabled = true;
    quizForm.hidden = true;
    resultsSection.hidden = true;

    try {
        // Requests a quiz for the selected topic.
        const data = await postJson('/api/quiz/generate', {
            topic: document.querySelector('#topic').value
        });

        currentQuestions = data.questions;
        renderQuestions(currentQuestions);
        quizForm.hidden = false;
        showMessage(`Your ${data.topic} quiz is ready.`);
    } catch (error) {
        showMessage(error.message);
    } finally {
        // Re-enables the button after the request finishes.
        generateButton.disabled = false;
    }
});

// Submits the user's answers for scoring.
quizForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    // Collects the selected answer for each question.
    const answers = currentQuestions.map((_, index) => {
        const selected = document.querySelector(
            `input[name="question-${index}"]:checked`
        );

        return selected ? Number(selected.value) : -1;
    });

    // Requires an answer for every question before submission.
    if (answers.some((answer) => answer < 0)) {
        showMessage('Answer every question before submitting.');
        return;
    }

    try {
        // Sends the answers, displays the score, and refreshes quiz history.
        const data = await postJson('/api/quiz/submit', { answers });
        renderResults(data);
        await loadQuizHistory();
        showMessage('');
    } catch (error) {
        showMessage(error.message);
    }
});

// Hides the current quiz and returns the page to topic selection.
document.querySelector('#try-again-button').addEventListener('click', () => {
    resultsSection.hidden = true;
    quizForm.hidden = true;
    showMessage('Choose a topic to generate another quiz.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Signs the user out when they click the sign-out button.
document.querySelector('#signout-button').addEventListener('click', async () => {
    try {
        await postJson('/api/auth/logout', {});
        window.location.href = '/signin.html';
    } catch (error) {
        showMessage(error.message);
    }
});

// Loads and displays the user's recent quiz attempts.
async function loadQuizHistory() {
    try {
        const response = await fetch('/api/quiz/history');
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Could not load quiz history.');
        }

        historyContent.replaceChildren();
        historyMessage.textContent = '';

        // Shows a message when the user has no completed quizzes yet.
        if (data.attempts.length === 0) {
            historyMessage.textContent = 'Your completed quizzes will appear here.';
            return;
        }

        // Builds a list of recent quiz attempts.
        const list = document.createElement('ul');

        data.attempts.forEach((attempt) => {
            const item = document.createElement('li');
            const date = new Date(attempt.createdAt).toLocaleString();

            item.textContent =
                `${date} - ${attempt.topic}: ${attempt.score}/${attempt.total}`;

            list.append(item);
        });

        historyContent.append(list);
    } catch (error) {
        historyMessage.textContent = error.message;
    }
}

// Loads quiz history when the page opens.
loadQuizHistory();