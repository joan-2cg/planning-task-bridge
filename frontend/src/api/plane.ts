import api from './axios';

// --- SHARED ENUM-LIKE TYPES ---
export type Priority = "urgent" | "high" | "medium" | "low" | "none" | null;

// --- LEGACY TYPES (COMPATIBILITY) ---
export interface ModuleStat {
  name: string;
  totalIssues: number;
  completedIssues: number;
  progressPercentage: number;
}

export interface ParentIssue {
  id: string;
  name: string;
  progress: number;
  total: number;
  completed: number;
}

export interface PlaneStats {
  totalIssues: number;
  totalModules?: number;
  stateDistribution: Record<string, number>;
  priorityDistribution: Record<string, number>;
  progressPercentage: number;
  moduleStats: ModuleStat[];
}

// --- STANDARDIZED CORE TYPES (CAMELCASE) ---

export interface LabelItem {
  name: string;
  color: string;
}

export interface RecentIssue {
  id: string;
  sequenceId: number;
  displayId: string;
  name: string;
  status: string;
  statusGroup: string;
  priority: Priority;
  labels: LabelItem[];
  modules: string[];
  updatedAt: string;
}

export interface KanbanIssue {
  id: string;
  sequenceId: number;
  displayId: string;
  name: string;
  priority: Priority;
  state: string;
  statusGroup: string;
  assignees: string[];
  labels: LabelItem[];
  isBlocked: boolean;
  updatedAt: string;
}

export interface KanbanBoardData {
  module_name: string;
  backlog: KanbanIssue[];
  blocked: KanbanIssue[];
  planned: KanbanIssue[];
  inProgress: KanbanIssue[];
  inReview: KanbanIssue[];
  certified: KanbanIssue[];
  cancelled: KanbanIssue[];
}

export interface PlaneModule {
  id: string;
  name: string;
  description?: string;
  totalIssues: number;
  completedIssues: number;
  progressPercentage: number;
  syncDate?: string;
}

export interface ModuleIssue {
  id: string;
  sequenceId: number;
  displayId: string;
  name: string;
  state: string;
  statusGroup: string;
  priority: string | null;
  assignees: string[];
  labels: LabelItem[];
  updatedAt: string;
}

export interface ModuleIssuesResponse {
  module: { id: string; name: string };
  issues: ModuleIssue[];
  total: number;
  completed: number;
}

export interface ModuleStats {
  total: number;
  byState: Record<string, number>;
  byPriority: Record<string, number>;
  completed: number;
  inProgress: number;
  blocked: number;
  progressPercentage: number;
}

export interface ModuleStatsResponse {
  module: { id: string; name: string };
  stats: ModuleStats;
}

// --- TASKS BY MODULE VIEW ---

export interface TaskByModule {
  id: string;
  sequenceId: number;
  displayId: string;
  name: string;
  priority: Priority;
  cycle: string | null;
  cycleId: string | null;
  labels: LabelItem[];
  startDate: string | null;
  dueDate: string | null;
  state: string;
  stateId: string;
  statusGroup?: string;
  assignees: string[];
  updatedAt: string | null;
}

export interface ModuleWithTasks {
  id: string;
  name: string;
  description?: string;
  totalIssues: number;
  completedIssues: number;
  progressPercentage: number;
  tasks: TaskByModule[];
}

export interface TasksByModuleResponse {
  status: string;
  modules: ModuleWithTasks[];
  total_tasks: number;
  total_modules: number;
  last_sync: string;
}

export interface FilterOptions {
  priorities: string[];
  cycles: Array<{ id: string; name: string }>;
  labels: LabelItem[];
}

export interface TasksFilteredResponse extends TasksByModuleResponse {
  filters_applied: {
    priority?: string;
    cycleId?: string;
    label?: string;
    moduleId?: string;
  };
}

// --- API SERVICE ---

export const planeService = {
  getStats: async () => {
    // Analytics can be heavy, increasing timeout to 60s
    const response = await api.get<{ status: string; data: PlaneStats }>('plane/stats', { 
      timeout: 60000 
    });
    return response.data.data;
  },

  getRecentIssues: async (limit: number = 15) => {
    const response = await api.get<{ status: string; data: RecentIssue[] }>(`plane/issues/recent?limit=${limit}`, {
      timeout: 60000
    });
    return response.data.data;
  },

  getKanbanBoard: async (moduleName: string) => {
    const response = await api.get<{ status: string; data: KanbanBoardData }>(`plane/kanban/${encodeURIComponent(moduleName)}`);
    return response.data.data;
  },
  
  syncData: async () => {
    const response = await api.post<{ status: string; message: string }>('plane/sync');
    return response.data;
  },

  checkUpdates: async () => {
    const response = await api.get<{ status: string; data: { has_changes: boolean, latest_update: string | null } }>('plane/check-updates');
    return response.data?.data || { has_changes: false, latest_update: null };
  },

  getModules: async () => {
    const response = await api.get<{ status: string; data: PlaneModule[] }>('plane/modules', {
      timeout: 60000
    });
    return response.data.data;
  },
  
  getModuleIssues: async (moduleId: string) => {
    const response = await api.get<{ status: string; data: ModuleIssuesResponse }>(`plane/modules/${moduleId}/issues`);
    return response.data.data;
  },
  
  getModuleStats: async (moduleId: string) => {
    const response = await api.get<{ status: string; data: ModuleStatsResponse }>(`plane/modules/${moduleId}/stats`);
    return response.data.data;
  },

  getTasksByModule: async () => {
    const response = await api.get<TasksByModuleResponse>('plane/tasks-by-module', {
      timeout: 60000
    });
    return response.data.modules;
  },

  getTasksFiltered: async (filters: {
    moduleId?: string;
    priority?: string;
    cycleId?: string;
    label?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters.moduleId) params.append('moduleId', filters.moduleId);
    if (filters.priority) params.append('priority', filters.priority);
    if (filters.cycleId) params.append('cycleId', filters.cycleId);
    if (filters.label) params.append('label', filters.label);
    
    const response = await api.get<TasksFilteredResponse>(`plane/tasks-by-module/filter?${params.toString()}`);
    return response.data.modules;
  },

  getFilterOptions: async () => {
    const response = await api.get<{ status: string; data: FilterOptions }>('plane/filter-options');
    return response.data.data;
  },

  getSystemConfig: async () => {
    const response = await api.get<{ status: string; data: any[] }>('plane/config');
    return response.data.data;
  },

  updatePlaneConfig: async (config: { base_url?: string; api_key?: string; workspace_slug?: string; project_id?: string }) => {
    const response = await api.patch<{ status: string; message: string }>('plane/config/plane', config);
    return response.data;
  },

  testConnection: async () => {
    const response = await api.get<{ status: string; connected: boolean; message?: string }>('plane/config/test-connection');
    return response.data;
  }
};
