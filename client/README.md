# ApprovalFlow Client

This is the React frontend for the ApprovalFlow hierarchical approval system.

## Features

- **User Authentication**: Login with email and password
- **Dashboard**: Overview of requests and statistics
- **Create Requests**: Submit new approval requests with amount-based approval levels
- **My Approvals**: Review and approve/reject pending requests (for approvers)
- **Submitted Requests**: View all your submitted requests and their status

## Demo Accounts

The system comes with pre-configured demo accounts:

- **Employee**: employee@company.com / password123
- **Manager**: manager@company.com / password123
- **Director**: director@company.com / password123
- **VP**: vp@company.com / password123
- **CFO**: cfo@company.com / password123

## Approval Levels

- ≤ $1,000: 1 approver
- $1,001 - $5,000: 2 approvers
- $5,001 - $10,000: 3 approvers
- $10,001 - $25,000: 4 approvers
- > $25,000: 5 approvers

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm start
   ```

3. Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

## Prerequisites

Make sure the backend server is running on port 5000 before starting the client.

## Available Scripts

- `npm start`: Runs the app in development mode
- `npm build`: Builds the app for production
- `npm test`: Launches the test runner
- `npm eject`: Ejects from Create React App (one-way operation)
