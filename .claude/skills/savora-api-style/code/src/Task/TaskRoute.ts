import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import * as taskController from './TaskController.js';

const router = Router();

router.use('/tasks', authenticate);

router.get('/tasks', taskController.getTaskList);
router.post('/tasks', taskController.createTask);
router.patch('/tasks/:taskId', taskController.updateTask);
router.delete('/tasks/:taskId', taskController.deleteTask);

export default router;
