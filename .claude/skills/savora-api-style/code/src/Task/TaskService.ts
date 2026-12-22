import { AppError } from '../utils/AppError.js';
import * as taskRepo from './TaskRepo.js';
import {
  TCreateTaskBody,
  TTaskListQuery,
  TUpdateTaskBody,
} from './TaskSchema.js';

// Business rules live here. A service throws AppError for expected failures and returns plain
// data. It never sees req or res and never builds a response object.

export const createTask = async (ownerId: string, body: TCreateTaskBody) => {
  return taskRepo.insertTask(ownerId, body);
};

export const getTasksForUser = async (
  ownerId: string,
  query: TTaskListQuery,
) => {
  const tasks = await taskRepo.findTasksByOwnerId(
    ownerId,
    query.limit,
    query.cursor,
  );

  // The client sends this back as `cursor` to get the next page
  const nextCursor =
    tasks.length === query.limit ? tasks[tasks.length - 1]?.task_id : null;

  return { tasks, nextCursor };
};

// Loads a task and checks it belongs to the user. 404 (not 403) hides that it exists
const getOwnedTask = async (taskId: string, userId: string) => {
  const task = await taskRepo.findTaskById(taskId);

  if (!task || task.owner_id !== userId) {
    throw new AppError(404, 'Task not found.');
  }

  return task;
};

export const updateTaskForUser = async (
  taskId: string,
  userId: string,
  body: TUpdateTaskBody,
) => {
  await getOwnedTask(taskId, userId);

  return taskRepo.updateTask(taskId, body);
};

export const deleteTaskForUser = async (
  taskId: string,
  userId: string,
): Promise<void> => {
  await getOwnedTask(taskId, userId);

  await taskRepo.deleteTask(taskId);
};
