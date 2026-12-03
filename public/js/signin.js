// retrieves the signin form and the form message element from the DOM
const signinForm = document.querySelector('#signin-form');
const formMessage = document.querySelector('#form-message');

// adds an event listener to the signin form that listens for the submit event
// when the form is submitted, it prevents the default form submission behavior and sends a POST request to the server with the user's credentials
signinForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    // Collects the form data and converts it into a JSON object to be sent in the request body
    const formData = new FormData(signinForm);
    const credentials = Object.fromEntries(formData.entries());

    try {
        // Sends the email and teh password to ther server as a JSON object in the request body. 
        // and waits for a response
        const response = await fetch('/api/auth/signin', {
            method: 'POST', 
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(credentials)

        });

        // Reads the response from the server and checks if the request was successful.
        // If the request was not successful, it throws an error with the message from the server or a default message.
        const result = await response.json();

        // Displays an error message if the request was not successful
        // otherwise redirects the user to the app page
        if (!response.ok) {
            throw new Error(result.message || 'Could not sign in.');
        }

        // Opens the app after the user has successfully signed in.
        window.location.href = '/app';
    } catch (error) {
        // Displays an error message if the request to the server fails or if the server returns an error
        formMessage.textContent = error.message;
    }
});