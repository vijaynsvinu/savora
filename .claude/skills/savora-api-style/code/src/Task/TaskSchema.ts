import { z } from 'zod';

export const CreateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
});

export const UpdateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  status: z.enum(['open', 'done']).optional(),
});

export const TaskIdParamsSchema = z.object({
  taskId: z.string().min(1),
});

export const TaskListQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type TCreateTaskBody = z.infer<typeof CreateTaskSchema>;
export type TUpdateTaskBody = z.infer<typeof UpdateTaskSchema>;
export type TTaskListQuery = z.infer<typeof TaskListQuerySchema>;
