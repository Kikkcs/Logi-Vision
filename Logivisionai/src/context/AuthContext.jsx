import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check both localStorage and sessionStorage on mount
    const token = localStorage.getItem('logivision_token') || sessionStorage.getItem('logivision_token');
    const savedRole = localStorage.getItem('logivision_role') || sessionStorage.getItem('logivision_role');
    const savedUser = localStorage.getItem('logivision_user');

    if (token) {
      setRole(savedRole);
      if (savedUser) {
        setUser(JSON.parse(savedUser));
      } else {
        setUser({ role: savedRole });
      }
    }
    setLoading(false);
  }, []);

  const setAuthData = (userData, token) => {
    localStorage.setItem('logivision_token', token);
    localStorage.setItem('logivision_role', userData.role);
    localStorage.setItem('logivision_user', JSON.stringify(userData));

    sessionStorage.setItem('logivision_token', token);
    sessionStorage.setItem('logivision_role', userData.role);

    setUser(userData);
    setRole(userData.role);
  };

  const login = async (email, password) => {
    try {
      const response = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || 'Login failed');
      }

      const { token, user: userData } = data.data;
      setAuthData(userData, token);

      return userData;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const logout = () => {
    localStorage.removeItem('logivision_token');
    localStorage.removeItem('logivision_role');
    localStorage.removeItem('logivision_user');
    sessionStorage.removeItem('logivision_token');
    sessionStorage.removeItem('logivision_role');
    setUser(null);
    setRole(null);
  };

  const hasRole = (allowedRoles) => {
    if (!user && !role) return false;
    if (allowedRoles.includes('ALL')) return true;
    const currentRole = role || user?.role;
    return allowedRoles.includes(currentRole);
  };

  return (
    <AuthContext.Provider value={{ user, role, login, logout, setAuthData, hasRole, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
