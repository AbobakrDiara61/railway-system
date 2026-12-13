import express from 'express';
import { idParam } from '../middlewares/idParam.js';
import { getAllUsers, getUserById, getReport, deleteUserById } from '../controllers/users.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { adminOnly } from '../middlewares/roleMiddleware.js';

const router = express.Router();
router.param('id', idParam);

// FR-18: Admin and Super Admin.
router.use(protect, adminOnly);

router.get('/',       getAllUsers);
router.get('/report', getReport);
router.get('/:id',    getUserById);
router.delete('/:id', deleteUserById);

export default router;
