const ADMIN_ROLES = ['admin', 'super-admin', 'super_admin'];

/**
 * Le compte peut-il ouvrir l'administration ? Rôle admin, super-admin, ou rôle
 * personnalisé actif avec des permissions. Sert à proposer l'entrée du menu :
 * le serveur reste seul juge (GET /admin/me, puis chaque route).
 */
export function mayEnterAdmin(user: any): boolean {
  return (Array.isArray(user?.roles) ? user.roles : []).some((role: any) => {
    if (typeof role === 'string') return ADMIN_ROLES.includes(role);
    if (ADMIN_ROLES.includes(role?.name)) return true;
    return !!role?.name && !role.isDisabled && !role.isDeleted && role.permissions?.length > 0;
  });
}
