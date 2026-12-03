// This script handles the signup form submission 
// and sends a POST request to the server with the user's account information.
const signupForm = document.querySelector('#signup-form');
const formMessage = document.querySelector('#form-message');

// Adds an event listener to the signup form that listens for the submit event
// When the form is submitted, it prevents the default form submission behavior 
// and sends a POST request to the server with the user's account information.
signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    // Collects the form data and converts it into a JSON object to be sent in the request body
    const formData = new FormData(signupForm);
    const account = Object.fromEntries(formData.entries());

    try {
        // Sends the account information to the server as a JSON object in the request body
        const response = await fetch('/api/auth/signup', {
            method: 'POST',
            headers: {
                'Content-type': 'application/json'
            },
            body: JSON.stringify(account)
        });

        // Reads the response from the server and checks if the request was successful
        // If the request was not successful, it throws an error with the message from the server or a default message.
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Could not create the account.');
        }

        // Displays a success message if the account was created successfully
        // and resets the signup form
        formMessage.textContent = result.message;
        signupForm.reset();
    } catch (error) {
        // Displays an error message if the request to the server fails 
        // or if the server returns an error
        formMessage.textContent = error.message;
    }
});