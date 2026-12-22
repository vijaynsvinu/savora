import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../utils/prisma.js';
import { TCreateTaskBody, TUpdateTaskBody } from './TaskSchema.js';

// The only file in this feature that talks to Prisma. No try/catch: a failed query throws,
// and the error handler turns it into a 500. An empty array means "found nothing".

// Public columns only. Add `select` to every query so nothing private leaks by accident
const TASK_SELECT = {
  task_id: true,
  title: true,
  status: true,
  created_at: true,
  owner_id: true,
} as const;

export const insertTask = async (ownerId: string, body: TCreateTaskBody) => {
  return prisma.task.create({
    data: {
      task_id: uuidv4(),
      title: body.title,
      owner_id: ownerId,
    },
    select: TASK_SELECT,
  });
};

export const findTaskById = async (taskId: string) => {
  return prisma.task.findUnique({
    where: { task_id: taskId },
    select: TASK_SELECT,
  });
};

export const findTasksByOwnerId = async (
  ownerId: string,
  limit: number,
  cursor?: string,
) => {
  return prisma.task.findMany({
    where: { owner_id: ownerId },
    select: TASK_SELECT,
    orderBy: { task_id: 'desc' },
    take: limit,
    // Cursor pagination: skip the cursor row itself
    ...(cursor ? { cursor: { task_id: cursor }, skip: 1 } : {}),
  });
};

export const updateTask = async (taskId: string, body: TUpdateTaskBody) => {
  return prisma.task.update({
    where: { task_id: taskId },
    data: body,
    select: TASK_SELECT,
  });
};

export const deleteTask = async (taskId: string): Promise<void> => {
  await prisma.task.delete({ where: { task_id: taskId } });
};
