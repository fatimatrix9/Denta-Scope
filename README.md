# DentaScope AI

**AI-assisted dental health conversations, image interpretation and appointment preparation — Node.js backend API**

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.18-000000?logo=express&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-2.0%20Flash-4285F4?logo=google&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES-F7DF1E?logo=javascript&logoColor=black)
![REST API](https://img.shields.io/badge/REST-JSON-0F766E)

**Project maintainer:** Fatima Ali  
**University:** Middlesex University Dubai  
**Degree:** BSc Artificial Intelligence and Data Science

## Overview

DentaScope AI is a backend prototype that brings conversational AI, multimodal image interpretation and structured symptom summaries into a single REST API. Designed to support a dental health application, the service accepts natural-language messages, dental X-rays or photographs, and previously recorded symptom logs. It obtains model-generated responses through Google's Gemini API and returns JSON for integration with a client application.

The backend keeps the Gemini credential on the server rather than exposing it in client code. Its focus is informational assistance and preparation for dental appointments, not clinical diagnosis or independent medical decision-making.

> **Project scope:** This repository contains the Node.js backend only. A mobile client, Supabase database, trained dental model and clinical validation dataset are not included. Model-generated observations and urgency labels are not a substitute for professional dental assessment.

## Key features

| Component | Functionality |
| --- | --- |
| Conversational assistant | Accepts dental symptom messages, previous conversation history and optional patient profile context. |
| Multimodal image processing | Sends up to three base64-encoded dental X-rays, teeth photos or gum photos to Gemini for text-based interpretation. |
| Structured observations | Extracts model-generated observations, areas to watch, recommended next steps, a dentist-facing summary and a disclaimer. |
| Urgency classification | Extracts one of four urgency tags from Gemini's response: `LOW`, `MODERATE`, `URGENT` or `EMERGENCY`. |
| Appointment preparation | Converts symptom logs into a concise, shareable pre-appointment report. |
| API configuration | Uses environment variables to configure the Gemini credential, server port and allowed browser origins. |
| Request protection | Includes Helmet security headers, API rate limiting and a JSON body-size limit. |
| Health monitoring | Exposes a lightweight health-check route. |

## Architecture

```mermaid
flowchart LR
    A["Client application"] -->|JSON HTTP request| B["Express REST API"]
    B --> C["Helmet, CORS, JSON parsing"]
    C --> D["Rate limiter /api/"]
    D --> E["Chat / image / report routes"]
    E --> F["Prompt and input preparation"]
    F -->|Axios HTTPS| G["Gemini 2.0 Flash"]
    G --> H["Text extraction and response parsing"]
    H -->|JSON response| A
```

### Processing workflow

1. A client sends a JSON request to the appropriate endpoint.
2. Express applies the configured middleware and request-size restrictions.
3. The route validates its primary input and assembles task-specific context.
4. Axios calls the Gemini `generateContent` endpoint.
5. The server formats the model response, extracting urgency tags and structured sections when applicable.
6. The client receives a JSON response for presentation in its interface.

The health-check endpoint returns local service metadata without contacting Gemini.

## Technology stack

| Technology | Role |
| --- | --- |
| Node.js | JavaScript runtime; the package requires version 18 or later. |
| Express | HTTP routing, middleware and JSON request handling. |
| Google Gemini 2.0 Flash | Text and image input processing through the Generative Language API. |
| Axios | HTTP client used to communicate with Gemini. |
| dotenv | Loads environment variables from a local `.env` file. |
| Helmet | Sets HTTP response security headers. |
| cors | Configures allowed cross-origin browser requests. |
| express-rate-limit | Applies request limits to API routes. |
| Nodemon | Development server with automatic restarts. |

The supplied lockfile preserves the existing dependency resolution.

## Repository structure

```text
DentaScope-AI/
├── .gitignore        # Excludes environment file and local dependencies
├── README.md         # Project documentation and API reference
├── package.json      # Dependencies, runtime requirement and npm scripts
├── package-lock.json # Locked dependency versions
└── server.js         # API middleware, Gemini integration and routes
```

## Getting started

### 1. Install the dependencies

Install Node.js (the package specifies Node.js 18 or later), then clone your repository and run:

```bash
git clone https://github.com/codingforfun99/DentaScope-AI.git
cd DentaScope-AI
npm ci
```

If the repository is published under a different name, use that repository's clone URL and folder name instead.

### 2. Configure the environment

Create a local `.env` file alongside `server.js`:

```dotenv
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
# ALLOWED_ORIGINS=https://your-client.example
```

Obtain a Gemini API credential from [Google AI Studio](https://aistudio.google.com/apikey). Replace the placeholder locally. Do not commit the real credential; the existing `.gitignore` already excludes `.env`.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Credential used for requests to the Gemini API. |
| `PORT` | Optional listening port; defaults to `3000`. |
| `ALLOWED_ORIGINS` | Optional comma-separated browser origin allowlist; defaults to `*` if unset. |

### 3. Launch the API

Development:

```bash
npm run dev
```

Standard start:

```bash
npm start
```

The default local address is `http://localhost:3000`.

### 4. Check the service

```bash
curl http://localhost:3000/health
```

Expected response from the existing code:

```json
{
  "status": "ok",
  "service": "DentAI API",
  "version": "1.0.0"
}
```

The health response retains the original internal service name because the implementation and response contract have not been changed. A successful health check does not verify connectivity to Gemini.

## REST API reference

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Returns service status, name and version. |
| POST | `/api/chat` | Generates a conversational response and urgency tag. |
| POST | `/api/analyze` | Generates structured observations from images and optional context. |
| POST | `/api/report` | Generates a pre-appointment summary from symptom logs. |

POST requests use `Content-Type: application/json`.

### 1. Conversational assistant

**POST `/api/chat`**

The endpoint accepts a message and optionally rebuilds the conversation history. Patient profile fields, when supplied, are included in the model prompt.

| Input field | Details |
| --- | --- |
| `message` | Required string; maximum 1,000 characters. |
| `history` | Optional array of previous messages containing `role` and `content`; defaults to an empty array. |
| `profile` | Optional object with `name`, `age` and `conditions`; defaults to an empty object. |

Example client request using synthetic data:

```javascript
const response = await fetch('http://localhost:3000/api/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    message: 'Example symptom entry for an API test.',
    history: [],
    profile: {
      name: 'Demo Patient',
      age: 28,
      conditions: []
    }
  })
});

const data = await response.json();
console.log(data.reply, data.urgency);
```

Response fields:
- `reply`: model-generated text with the parsed urgency marker removed.
- `urgency`: the parsed urgency label.

### 2. Dental image interpretation

**POST `/api/analyze`**

The route sends image data and a corresponding prompt to Gemini. The accepted image categories are `Dental X-ray`, `Teeth photo` and `Gum photo`.

| Input field | Details |
| --- | --- |
| `images` | Required array containing one to three image objects. Each object includes `base64` and optionally `mimeType` (defaults to `image/jpeg`). |
| `imageType` | Optional category; defaults to `Dental X-ray`. |
| `note` | Optional supporting text; defaults to an empty string. |

The server forwards base64 data through Gemini's inline image input. Use an authorized, non-identifying test image when evaluating the endpoint.

```javascript
const response = await fetch('http://localhost:3000/api/analyze', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    images: [
      { base64: 'REPLACE_WITH_BASE64_TEST_IMAGE', mimeType: 'image/jpeg' }
    ],
    imageType: 'Dental X-ray',
    note: 'Example test image.'
  })
});

const data = await response.json();
console.log(data.urgency, data.sections);
```

Returned JSON fields:

| Field | Description |
| --- | --- |
| `urgency` | Parsed model-generated urgency tag. |
| `sections` | Object containing the five extracted textual sections below. |
| `raw` | Model response text after the urgency tag is removed. |

The response parser attempts to extract these exact section keys:

- `WHAT WE OBSERVED`
- `AREAS TO WATCH`
- `RECOMMENDED NEXT STEPS`
- `WHAT TO TELL YOUR DENTIST`
- `DISCLAIMER`

Section content can be empty if the model does not follow the expected format.

### 3. Pre-appointment report

**POST `/api/report`**

This endpoint converts symptom logs into a professionally formatted text summary intended to help prepare for a dental appointment. The prompt requests a report of fewer than 200 words, including the symptom timeline, progression, affected areas and observed patterns.

| Input field | Details |
| --- | --- |
| `logs` | Required non-empty symptom-log array. |
| `profile` | Optional object with patient name and age. |

```javascript
const response = await fetch('http://localhost:3000/api/report', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    logs: [{ date: '2026-01-01', note: 'Synthetic symptom log for testing.' }],
    profile: { name: 'Demo Patient', age: 28 }
  })
});

const data = await response.json();
console.log(data.report);
```

The endpoint returns the model-generated summary as `report`. The report length is requested in the prompt rather than enforced by the backend.

## Model integration

The existing service calls:

```text
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent
```

The API key is passed by the server as a query parameter. The shared helper submits `contents` and a generation configuration, then extracts the first returned candidate's text.

| Task | Temperature | Maximum output tokens |
| --- | ---: | ---: |
| Chat | 0.7 | 1024 |
| Image interpretation | 0.4 | 1024 |
| Report generation | 0.5 | 1024 |

The model name and generation parameters match the supplied implementation. Actual model availability and successful responses depend on the provider and configured account.

## Input limits and error handling

- The `/api/` routes share an IP-based limiter: 50 requests per 15-minute window.
- JSON bodies are limited to 10 MB, including base64 image content.
- Chat requires a non-empty string and accepts no more than 1,000 characters.
- Image interpretation requires at least one image and allows no more than three.
- Report generation requires a non-empty symptom-log array.
- Route validation returns HTTP `400`; exhausted API rate limits return `429`; caught model service errors return `500` with a user-facing error message.
- `/health` is outside the `/api/` rate limiter.

These checks are not comprehensive schema validation.

## Deployment

The service can be hosted as a Node.js web application on a platform such as Railway.

1. Push the repository files to GitHub.
2. Connect the GitHub repository to a new hosting project.
3. Set `GEMINI_API_KEY` in the hosting platform's environment variables.
4. Configure `ALLOWED_ORIGINS` for the intended browser client and use the hosting platform's assigned port.
5. Start the application using `npm start`.
6. Verify the deployed `/health` endpoint, then test the API using synthetic inputs.

A connected frontend should use the deployed server's base URL. The supplied archive does not include frontend or deployment configuration files.

## Security and prototype boundaries

- Gemini requests are made from the backend; never place the service credential in frontend code or Git history.
- Helmet, CORS and IP-based request limiting are present. CORS alone is not authentication; this prototype does not include user authentication or authorization.
- Model requests can contain patient profile details, image data, conversation history and symptom logs. Use synthetic or de-identified data for testing. Any real patient-data deployment requires an appropriate privacy, security and access-control review.
- The urgency parser falls back to `LOW` when a recognized marker is absent. This is an implementation detail, not a reliable safety assessment, and must be addressed before any clinical use.
- The model output can be incomplete or inaccurate. The prototype is not clinically validated and should not be relied on for diagnosis, treatment, emergency triage or medical decisions.
- The archive contains backend source files only; there are no supplied interface screenshots or clinical evaluation results.

## Project maintainer

**Fatima Ali**  
BSc Artificial Intelligence and Data Science  
Middlesex University Dubai
