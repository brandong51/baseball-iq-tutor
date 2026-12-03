const username = document.querySelector('#username');
const dashboardMessage = document.querySelector('#dashboard-message');
const signoutButton = document.querySelector('#signout-button');

// Checks if the user is signed in and loads their information, if not redirects to the sign-in page
async function loadUser() {
    try {
        // Retrieve the current user's information from the server
        const response = await fetch('/api/auth/me');

        // Sends the user to the sign-in page if they are not signed in
        if (!response.ok) {
            window.location.replace('/signin.html');
            return;
        }

        // If the user is signed in, display their username on the dashboard
        const user = await response.json();
        username.textContent = user.username;
    } catch (error) {
        dashboardMessage.textContent = 'Could not load your account.';
    }
}

// The user is signed out when they click on the sign-out button. 
signoutButton.addEventListener('click', async () => {
    try {
        // Sends a request to the server to sign out the user
        const response = await fetch('/api/auth/logout', {
            method: 'POST'
        });

        if (!response.ok) {
            throw new Error('Could not sign out.');
        }

        // Redirects the user to the sign-in page after signing out
        window.location.href = '/signin.html';
    } catch (error) {
        // Displays an error message if the sign-out process does not work
        dashboardMessage.textContent = error.message;
    }
});

// The user's information is loaded when the page is loaded, if they are not signed in they will be redirected to the sign-in page
loadUser();

// Handles the submission of the tutor form, sending the user's question to the server, and displaying the response
const tutorForm = document.querySelector('#tutor-form');
const questionInput = document.querySelector('#question');
const tutorResponse = document.querySelector('#tutor-response');

// The user's question is sent to the server when the form is submitted.
tutorForm.addEventListener('submit', async (event) => {
    // Prevents the default form submission behavior, which would reload the page
    event.preventDefault();

    // Disables the submit button and changes its text to indicate that the request is being processed
    const submitButton = tutorForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = 'Thinking...';
    tutorResponse.textContent = '';

    try {
        // Sends the user's question to the server and waits for a response
        // The server processes the question and returns an answer, which is then displayed to the user
        // The question is sent as a JSON object in the request body
        const response = await fetch('/api/tutor/ask', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                question: questionInput.value
            })
        });

        // The tutor's response is extracted from the server's response and displayed to the user. 
        // If there is an error, it is caught and displayed instead.
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'The tutor could not answer.');
        }

        tutorResponse.textContent = result.answer || 'No answer was returned.';
    } catch (error) {
        // Displays an error message if the request to the server fails or if the server returns an error
        tutorResponse.textContent = error.message;
    } finally {
        // Re-enables the submit button and resets its text after the request is complete, regardless of success or failure
        submitButton.disabled = false;
        submitButton.textContent = 'Ask the tutor';
    }
});