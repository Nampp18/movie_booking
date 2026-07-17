import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv/config';
import mongoConnect from './config/database.js';
import { clerkMiddleware } from '@clerk/express';
import { serve } from "inngest/express";
import { inngest, functions } from "./Inngest/index.js"
import showRouter from './Routes/showrouter.js';
import bookingRouter from './Routes/bookingrouter.js';
import adminRouter from './Routes/adminrouter.js';
import userRouter from './Routes/userrouter.js';
import { stripeWebhooks } from './Control/Stripewebhooks.js';
import { sepayWebhook } from './Control/Sepaywebhooks.js';
import { clerkWebhook } from './Control/Clerkwebhooks.js';

const app = express();
const port = 3000;
await mongoConnect();

app.post('/api/stripe', express.raw({type : "application/json"}), stripeWebhooks);
app.post('/api/clerk', express.raw({type : "application/json"}), clerkWebhook);

//Middleware 
app.use(express.json());
app.use(cors({
  origin: true, 
  credentials: true
}));
app.use(clerkMiddleware())

//Routes
// app.get('/', (req,res) => {res.send('Server is live!')});
app.use("/api/inngest", serve({ client: inngest, functions }));
app.use("/api/show", showRouter);
app.use("/api/booking", bookingRouter);
app.use("/api/admin", adminRouter);
app.use('/api/user', userRouter);
app.post('/api/sepay-webhook', sepayWebhook);

import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.static(path.join(__dirname, '../client/dist')));

app.get('/*splat', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

// Listen at port : 3000
app.listen(port, () => {
    console.log(`Server listening at http://localhost:${port}`);
})

export default app;