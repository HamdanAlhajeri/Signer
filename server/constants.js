// Role hierarchy definition - used throughout the application
const ROLE_HIERARCHY = ['engineer', 'employee', 'manager', 'director', 'vp', 'cfo'];
const ALL_ROLES = [...ROLE_HIERARCHY, 'admin'];

module.exports = {
  ROLE_HIERARCHY,
  ALL_ROLES
};
