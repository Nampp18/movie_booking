import express from 'express';
import { createBooking, getoccupiedSeats, getBookingStatus, getBankInfo } from '../Control/Bookingscontrol.js';

const bookingRouter = express.Router();

bookingRouter.post('/create', createBooking);
bookingRouter.get('/seats/:showId', getoccupiedSeats);
bookingRouter.get('/status/:bookingId', getBookingStatus);
bookingRouter.get('/bank-info/:bookingId', getBankInfo);

export default bookingRouter;
