import { AdminChartData } from '../../models/shared.types';

export interface AdminUser {
  _id: string;
  name: string;
  /** Vide pour un compte identifié par son numéro (`loginMethod: 'phone'`). */
  email: string;
  loginMethod?: 'email' | 'phone';
  phoneNumber?: string;
  profilePicture?: string;
  status?: 'active' | 'inactive' | 'suspended';
  emailConfirmed: boolean;
  telConfirmed?: boolean;
  twoFactorEnabled?: boolean;
  roles: AdminUserRole[];
  lastLoginAt?: Date;
  /** Dernière utilisation du site et de l'application mobile (à une heure près). */
  lastWebActivityAt?: Date | null;
  lastMobileActivityAt?: Date | null;
  /** Abonnement en cours (liste admin) : palier de la grille et montant mensuel. */
  subscription?: {
    plan: string;
    currentTier: string | null;
    monthlyAmount: number;
    accountStatus: 'active' | 'suspended' | 'disabled';
  } | null;
  userType?: string;
  lastLoginIP?: string;
  loginCount?: number;
  country?: string;
  location?: string;
  timezone?: string;
  preferredLanguage?: string;
  preferredCurrency?: string;
  createdAt: Date;
  updatedAt?: Date;
  createdBy?: string;
  bio?: string;
  coverPicture?: string;
  whatsappContact?: string;
  skype?: string;
  websiteLink?: string;
}

export interface AdminUserRole {
  _id: string;
  name: string;
  displayName: string;
  color?: string;
  permissions: string[];
}

export interface AdminUserStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  suspendedUsers: number;
  bannedUsers: number;
  pendingUsers: number;
  newUsersThisMonth: number;
  newUsersThisWeek: number;
  newUsersToday: number;
  activity?: Array<{ days: number; total: number; web: number; mobile: number; both: number }>;
  verifiedUsers: number;
  unverifiedUsers: number;
  twoFactorEnabledUsers: number;
  usersWithTwoFactor: number;
  averageLoginFrequency: number;
  topCountries: CountryStats[];
  topCities: CityStats[];
  userGrowthChart: AdminChartData[];
  registrationTrend: AdminChartData[];
  statusDistribution: StatusDistribution[];
  roleDistribution: RoleDistribution[];
  recentActivities: UserActivity[];
}

export interface CountryStats {
  country: string;
  count: number;
  percentage: number;
}

export interface CityStats {
  city: string;
  country: string;
  count: number;
  percentage: number;
}

// ChartData moved to shared.types.ts as AdminChartData

export interface StatusDistribution {
  status: string;
  count: number;
  percentage: number;
  color: string;
}

export interface RoleDistribution {
  roleName: string;
  roleColor: string;
  count: number;
  userCount: number;
  percentage: number;
}

export interface UserActivity {
  _id: string;
  userId: string;
  userName: string;
  action: string;
  description: string;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  timestamp: Date;
  metadata: any;
  createdAt: Date;
}

export interface AdminUserFilters {
  search?: string;
  status?: string;
  role?: string;
  country?: string;
  city?: string;
  emailConfirmed?: boolean;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  createdFrom?: Date;
  createdTo?: Date;
  /** Comptes utilisés depuis `activeDays` jours. */
  activeOn?: 'any' | 'web' | 'mobile';
  activeDays?: number;
  lastLoginFrom?: Date;
  lastLoginTo?: Date;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface CreateAdminUserDto {
  name: string;
  /** Sans adresse, le compte se connecte avec son numéro. */
  email?: string;
  password?: string;
  phoneNumber?: string;
  roles?: string[];
  status?: string;
  country?: string;
  sendWelcomeEmail?: boolean;
}

export interface UpdateAdminUserDto {
  name?: string;
  /** Identifiant de connexion : super-admin seulement. */
  email?: string;
  phoneNumber?: string;
  status?: string;
  country?: string;
  emailConfirmed?: boolean;
}

export interface BulkActionDto {
  action: 'activate' | 'deactivate' | 'suspend' | 'delete' | 'assign_role' | 'remove_role';
  userIds: string[];
  data?: {
    roleId?: string;
    reason?: string;
    [key: string]: any;
  };
}

export interface AdminUsersStateModel {
  users: AdminUser[];
  selectedUser: AdminUser | null;
  stats: AdminUserStats | null;
  filters: AdminUserFilters;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  loading: boolean;
  error: any;
  lastUpdated: Date | null;
  /** Dernier e-mail demandé (bienvenue, réinitialisation) : parti, non parti, ou aucun. */
  lastEmailSent: boolean | null;
  lastBulkResult: { deleted?: number; updated?: number; refused?: Array<{ id: string; reason: string }> } | null;
}
