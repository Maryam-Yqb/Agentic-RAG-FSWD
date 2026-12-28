export const ROLES = ["user", "teacher", "admin"];
export const roleName = (role) => (role === "admin" ? "Admin" : role === "teacher" ? "Teacher" : "Student");
