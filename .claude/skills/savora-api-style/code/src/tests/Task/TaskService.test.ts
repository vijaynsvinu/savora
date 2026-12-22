import { afterEach, describe, expect, test, vi } from 'vitest';
import * as taskRepo from '../../Task/TaskRepo.js';
import { getTasksForUser, updateTaskForUser } from '../../Task/TaskService.js';
import { AppError } from '../../utils/AppError.js';

// Service tests mock the Repo, so no database is needed.
// Test names say the situation and the result. Each thrown AppError gets its own test.

const OWNER_ID = 'user-1';

const buildTask = (overrides = {}) => ({
  task_id: 'task-1',
  title: 'Write skill',
  status: 'open',
  created_at: new Date(),
  owner_id: OWNER_ID,
  ...overrides,
});

describe('TaskService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('updateTaskForUser', () => {
    test('owner updates their task, returns the updated task', async () => {
      vi.spyOn(taskRepo, 'findTaskById').mockResolvedValue(buildTask());
      const updateSpy = vi
        .spyOn(taskRepo, 'updateTask')
        .mockResolvedValue(buildTask({ status: 'done' }));

      const result = await updateTaskForUser('task-1', OWNER_ID, {
        status: 'done',
      });

      expect(result.status).toBe('done');
      expect(updateSpy).toHaveBeenCalledWith('task-1', { status: 'done' });
    });

    test('task does not exist, throws 404 and never updates', async () => {
      vi.spyOn(taskRepo, 'findTaskById').mockResolvedValue(null);
      const updateSpy = vi.spyOn(taskRepo, 'updateTask');

      await expect(
        updateTaskForUser('missing', OWNER_ID, { status: 'done' }),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(updateSpy).not.toHaveBeenCalled();
    });

    test('task belongs to someone else, throws 404 (hides that it exists)', async () => {
      vi.spyOn(taskRepo, 'findTaskById').mockResolvedValue(
        buildTask({ owner_id: 'other' }),
      );

      await expect(
        updateTaskForUser('task-1', OWNER_ID, { status: 'done' }),
      ).rejects.toBeInstanceOf(AppError);
    });
  });

  describe('getTasksForUser', () => {
    test('full page, returns nextCursor from the last task', async () => {
      vi.spyOn(taskRepo, 'findTasksByOwnerId').mockResolvedValue([
        buildTask({ task_id: 'b' }),
        buildTask({ task_id: 'a' }),
      ]);

      const result = await getTasksForUser(OWNER_ID, { limit: 2 });

      expect(result.nextCursor).toBe('a');
    });

    test('short page, nextCursor is null', async () => {
      vi.spyOn(taskRepo, 'findTasksByOwnerId').mockResolvedValue([buildTask()]);

      const result = await getTasksForUser(OWNER_ID, { limit: 20 });

      expect(result.nextCursor).toBeNull();
    });
  });
});
