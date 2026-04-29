const axios = require('axios');

async function testAuth() {
  const baseURL = 'http://localhost:5000';
  
  try {
    console.log('Testing authentication flow...\n');
    
    // Test login
    console.log('1. Testing login with admin credentials...');
    const loginResponse = await axios.post(`${baseURL}/api/auth/login`, {
      email: 'admin@company.com',
      password: 'admin123'
    });
    
    console.log('✅ Login successful');
    console.log('User:', loginResponse.data.user);
    
    const token = loginResponse.data.token;
    console.log('Token received:', token.substring(0, 20) + '...');
    
    // Test authenticated request
    console.log('\n2. Testing authenticated admin API call...');
    const adminResponse = await axios.get(`${baseURL}/api/admin/stats`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('✅ Admin API call successful');
    console.log('Stats:', adminResponse.data);
    
    // Test users endpoint
    console.log('\n3. Testing users endpoint...');
    const usersResponse = await axios.get(`${baseURL}/api/users`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('✅ Users API call successful');
    console.log('Users count:', usersResponse.data.length);
    
  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
  }
}

testAuth();

