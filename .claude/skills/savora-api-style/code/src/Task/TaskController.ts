import { Request, Response } from 'express';
import * as taskService from './TaskService.js';
import {
  CreateTaskSchema,
  TaskIdParamsSchema,
  TaskListQuerySchema,
  UpdateTaskSchema,
} from './TaskSchema.js';

// A controller: parse the request, call ONE service function, send the response.
// No business rules and no try/catch. A throw goes to errorHandler (Express 5 does this
// for async handlers). `authenticate` runs before these, so req.user is always set.

export const createTask = async (req: Request, res: Response) => {
  const body = CreateTaskSchema.parse(req.body);

  const task = await taskService.createTask(req.user!.userId, body);

  res.status(201).json({ message: 'Task created.', data: task });
};

export const getTaskList = async (req: Request, res: Response) => {
  const query = TaskListQuerySchema.parse(req.query);

  const result = await taskService.getTasksForUser(req.user!.userId, query);

  res.status(200).json({ message: 'Tasks fetched.', data: result });
};

export const updateTask = async (req: Request, res: Response) => {
  const { taskId } = TaskIdParamsSchema.parse(req.params);
  const body = UpdateTaskSchema.parse(req.body);

  const task = await taskService.updateTaskForUser(
    taskId,
    req.user!.userId,
    body,
  );

  res.status(200).json({ message: 'Task updated.', data: task });
};

export const deleteTask = async (req: Request, res: Response) => {
  const { taskId } = TaskIdParamsSchema.parse(req.params);

  await taskService.deleteTaskForUser(taskId, req.user!.userId);

  res.status(200).json({ message: 'Task deleted.', data: null });
};
