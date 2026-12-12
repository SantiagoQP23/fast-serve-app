import { restaurantApi } from "@/core/api/restaurantApi";
import {
  CheckTaskItemInput,
  CreateTaskInput,
  Task,
  TaskList,
  TaskListInput,
  TaskRun,
  TaskStatus,
  TaskTemplate,
  TasksHistory,
  TasksToday,
  UpdateTaskInput,
} from "../models/task.model";

export class TasksService {
  static async getToday(): Promise<TasksToday> {
    const { data } = await restaurantApi.get<TasksToday>("/tasks/today");
    return data;
  }

  static async getRun(id: string): Promise<TaskRun> {
    const { data } = await restaurantApi.get<TaskRun>(`/tasks/runs/${id}`);
    return data;
  }

  static async checkItem(
    runId: string,
    itemId: string,
    input: CheckTaskItemInput,
  ): Promise<TaskRun> {
    const { data } = await restaurantApi.patch<TaskRun>(
      `/tasks/runs/${runId}/items/${itemId}`,
      input,
    );
    return data;
  }

  static async getHistory(date: string): Promise<TasksHistory> {
    const { data } = await restaurantApi.get<TasksHistory>("/tasks/history", {
      params: { date },
    });
    return data;
  }

  // Lists (owner/admin)

  static async getLists(): Promise<TaskList[]> {
    const { data } = await restaurantApi.get<TaskList[]>("/tasks/lists");
    return data;
  }

  static async getList(id: string): Promise<TaskList> {
    const { data } = await restaurantApi.get<TaskList>(`/tasks/lists/${id}`);
    return data;
  }

  static async createList(input: TaskListInput): Promise<TaskList> {
    const { data } = await restaurantApi.post<TaskList>("/tasks/lists", input);
    return data;
  }

  static async updateList(id: string, input: TaskListInput): Promise<TaskList> {
    const { data } = await restaurantApi.put<TaskList>(
      `/tasks/lists/${id}`,
      input,
    );
    return data;
  }

  static async deleteList(id: string): Promise<void> {
    await restaurantApi.delete(`/tasks/lists/${id}`);
  }

  static async reorderLists(ids: string[]): Promise<TaskList[]> {
    const { data } = await restaurantApi.put<TaskList[]>("/tasks/lists/order", {
      ids,
    });
    return data;
  }

  static async getTemplates(): Promise<TaskTemplate[]> {
    const { data } = await restaurantApi.get<TaskTemplate[]>(
      "/tasks/lists/templates",
    );
    return data;
  }

  static async createFromTemplates(keys: string[]): Promise<TaskList[]> {
    const { data } = await restaurantApi.post<TaskList[]>(
      "/tasks/lists/templates",
      { keys },
    );
    return data;
  }

  // One-off tasks

  static async getTasks(params: {
    scope?: "mine" | "all";
    status?: TaskStatus;
  }): Promise<Task[]> {
    const { data } = await restaurantApi.get<Task[]>("/tasks", { params });
    return data;
  }

  static async createTasks(input: CreateTaskInput): Promise<Task[]> {
    const { data } = await restaurantApi.post<Task[]>("/tasks", input);
    return data;
  }

  static async updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
    const { data } = await restaurantApi.patch<Task>(`/tasks/${id}`, input);
    return data;
  }
}
