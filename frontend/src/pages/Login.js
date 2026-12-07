import React, { useState } from 'react';
import {
  Box,
  CardContent,
  TextField,
  Button,
  Typography,
  Container,
  Alert,
  InputAdornment,
  IconButton,
  Paper,
  Avatar,
  CircularProgress,
} from '@mui/material';
import {
  Person as PersonIcon,
  Lock as LockIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
  Login as LoginIcon,
  PersonAdd as PersonAddIcon,
  Security as SecurityIcon,
} from '@mui/icons-material';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { brand } from '../theme';

// Seeded PRNG so the decorative pattern is identical on every render/load
const createRandom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Decorative diagonal stripes: { x, y, length, thickness, angle, color, opacity }
const STRIPES = (() => {
  const rand = createRandom(20261207);
  const between = (min, max) => min + rand() * (max - min);
  const pick = (items) => items[Math.floor(rand() * items.length)];
  // Mostly "\" bands with fewer "/" bands, like woven light glass
  const angle = () => (rand() < 0.65 ? 45 : -45);
  const stripes = [];

  // Wide translucent bands
  for (let i = 0; i < 46; i++) {
    stripes.push({
      x: between(-700, 1000),
      y: between(-500, 1000),
      length: between(500, 1600),
      thickness: between(18, 150),
      angle: angle(),
      color: pick([brand[100], brand[200], brand[200], brand[300], brand[50]]),
      opacity: between(0.08, 0.32),
      blur: pick(['medium', 'heavy', 'heavy']),
    });
  }

  // Soft white highlights for a layered glass look
  for (let i = 0; i < 14; i++) {
    stripes.push({
      x: between(-500, 900),
      y: between(-300, 900),
      length: between(300, 1000),
      thickness: between(6, 60),
      angle: angle(),
      color: '#ffffff',
      opacity: between(0.25, 0.6),
      blur: 'medium',
    });
  }

  // Short, saturated accent bars (lightly blurred for depth of field)
  for (let i = 0; i < 26; i++) {
    stripes.push({
      x: between(-50, 950),
      y: between(-50, 900),
      length: between(60, 300),
      thickness: between(6, 20),
      angle: angle(),
      color: pick([brand[500], brand[500], brand[600], brand[400]]),
      opacity: between(0.45, 0.85),
      blur: pick(['soft', 'soft', 'medium']),
    });
  }

  return stripes;
})();

const BLUR_LEVELS = { soft: 1.2, medium: 3.5, heavy: 8 };

function DiagonalBackground() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        background: `linear-gradient(90deg, ${brand[100]} 0%, ${brand[50]} 55%, #fdf9fa 100%)`,
      }}
    >
      <Box
        component="svg"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMinYMid slice"
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      >
        <defs>
          {Object.entries(BLUR_LEVELS).map(([name, deviation]) => (
            // User-space region so blur isn't clipped on thin, rotated bars
            <filter
              key={name}
              id={`login-bg-blur-${name}`}
              filterUnits="userSpaceOnUse"
              x="-2000"
              y="-2000"
              width="5000"
              height="5000"
            >
              <feGaussianBlur stdDeviation={deviation} />
            </filter>
          ))}
          <linearGradient id="login-bg-fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0.85" />
            <stop offset="0.8" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="login-bg-mask">
            <rect width="1440" height="900" fill="url(#login-bg-fade)" />
          </mask>
        </defs>
        <g mask="url(#login-bg-mask)">
          {STRIPES.map(({ x, y, length, thickness, angle, color, opacity, blur }, i) => (
            <rect
              key={i}
              x={x}
              y={y}
              width={length}
              height={thickness}
              rx={Math.min(thickness / 2, 10)}
              fill={color}
              opacity={opacity}
              filter={`url(#login-bg-blur-${blur})`}
              transform={`rotate(${angle} ${x} ${y})`}
            />
          ))}
        </g>
      </Box>
    </Box>
  );
}

function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({ username: '', password: '' });

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || '/';

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.username.trim() || !formData.password) {
      setError('Please enter your username/email and password');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await login({
        username: formData.username.trim(),
        password: formData.password,
      });

      if (result.success) {
        navigate(from, { replace: true });
      } else {
        setError(result.message);
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    // Pinned to the viewport so the login page never scrolls
    <Box sx={{ position: 'fixed', inset: 0, overflow: 'hidden', zIndex: 1 }}>
    <DiagonalBackground />
    <Container maxWidth="sm" sx={{ position: 'relative', height: '100%' }}>
      <Box
        sx={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          py: 2
        }}
      >
        <Paper elevation={6} sx={{ width: '100%', borderRadius: 3, overflow: 'hidden' }}>
          <Box
            sx={{
              bgcolor: 'primary.main',
              color: 'white',
              p: 3,
              textAlign: 'center'
            }}
          >
            <Avatar
              sx={{
                bgcolor: 'white',
                color: 'primary.main',
                width: 48,
                height: 48,
                mx: 'auto',
                mb: 1.5,
                '@media (max-height: 640px)': { display: 'none' },
              }}
            >
              <PersonAddIcon />
            </Avatar>
            <Typography variant="h5" gutterBottom fontWeight={600}>
              Need to register a customer?
            </Typography>
            <Typography variant="body1" sx={{ opacity: 0.9, mb: 2 }}>
              Add a new customer in a few steps. No sign-in required.
            </Typography>
            <Button
              component={Link}
              to="/customers/add"
              fullWidth
              variant="contained"
              size="large"
              startIcon={<PersonAddIcon />}
              sx={{
                py: 1.25,
                borderRadius: 2,
                textTransform: 'none',
                fontSize: '1.1rem',
                fontWeight: 600,
                bgcolor: 'white',
                color: 'primary.main',
                '&:hover': { bgcolor: 'grey.100' },
              }}
            >
              Register a Customer
            </Button>
          </Box>

          <CardContent sx={{ p: 3, '&:last-child': { pb: 3 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              <SecurityIcon color="action" fontSize="small" />
              <Typography variant="subtitle1" fontWeight={600}>
                Staff sign-in
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Sign in to access the CRM dashboard.
            </Typography>

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Username or Email"
                  name="username"
                  autoComplete="username"
                  value={formData.username}
                  onChange={handleInputChange}
                  required
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonIcon color="action" />
                      </InputAdornment>
                    ),
                  }}
                  variant="outlined"
                />

                <TextField
                  fullWidth
                  size="small"
                  label="Password"
                  name="password"
                  autoComplete="current-password"
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={handleInputChange}
                  required
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockIcon color="action" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPassword(!showPassword)}
                          edge="end"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  variant="outlined"
                />

                <Button
                  type="submit"
                  fullWidth
                  variant="outlined"
                  disabled={loading}
                  startIcon={loading ? <CircularProgress size={18} /> : <LoginIcon />}
                  sx={{
                    py: 1,
                    borderRadius: 2,
                    textTransform: 'none',
                    fontWeight: 600,
                  }}
                >
                  {loading ? 'Signing In...' : 'Sign In'}
                </Button>

                <Typography variant="body2" color="text.secondary" textAlign="center">
                  Accounts are managed in Apollo. Contact your administrator if you need access.
                </Typography>
              </Box>
            </form>
          </CardContent>
        </Paper>
      </Box>
    </Container>
    </Box>
  );
}

export default Login;
