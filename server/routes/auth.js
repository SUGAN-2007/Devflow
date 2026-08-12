import express from 'express';
const router = express.Router();

router.get('/', (req, res) => res.json({ message: 'Endpoint active' }));

export default router;
