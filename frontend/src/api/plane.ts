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

// --- ACHIEVEMENT TRACKER TYPES ---

export interface LabelProgress {
  completed: number;
  total: number;
  progress: number;
}

export interface AchievementsShortTerm {
  cycle_name: string;
  total_completed: number;
  total_issues: number;
  overall_progress: number;
  velocity: number;
  by_label: Record<string, LabelProgress>;
  top_labels: Array<{ label: string } & LabelProgress>;
}

export interface AchievementsMediumTerm {
  avg_velocity: number;
  trend: 'ascendente' | 'descendente' | 'estable';
  cycles_to_completion: number | null;
  snapshots_analyzed: number;
  by_label: Record<string, number>;
}

export interface AchievementsLongTerm {
  total_snapshots: number;
  overall_progress: number;
  most_advanced_label: string | null;
  needs_attention_label: string | null;
  by_label: Record<string, LabelProgress>;
  history_velocity: { max: number; min: number; average: number; total_cycles: number };
}

export interface AchievementsNarrative {
  short_term: string;
  medium_term: string;
  long_term: string;
}

export interface AchievementsSummary {
  short_term: AchievementsShortTerm;
  medium_term: AchievementsMediumTerm;
  long_term: AchievementsLongTerm;
  narrative: AchievementsNarrative;
  last_snapshot: string;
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
    const response = await api.post<{ status: string; message: string }>('plane/sync', {}, {
      timeout: 120000,
    });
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
  },

  getAchievements: async (regenerate = false): Promise<AchievementsSummary | null> => {
    const url = regenerate ? 'plane/achievements?regenerate=true' : 'plane/achievements';
    const response = await api.get<{ status: string; data: any }>(url, { timeout: 30000 });
    const data = response.data.data;
    // Sin snapshots aún — el backend devuelve {message: "..."} en lugar del summary
    if (!data || 'message' in data || !data.short_term) return null;
    return data as AchievementsSummary;
  },

  forceAchievementsSnapshot: async () => {
    const response = await api.post<{ status: string; data: any }>('plane/achievements/snapshot');
    return response.data;
  },
};
