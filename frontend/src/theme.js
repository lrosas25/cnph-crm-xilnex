import { createTheme } from '@mui/material/styles';

// Brand palette built around dusty rose #C0848E
export const brand = {
  50: '#FBF4F5',
  100: '#F5E6E9',
  200: '#ECCFD4',
  300: '#DFB3BA',
  400: '#D49AA4',
  500: '#C0848E',
  600: '#A86574',
  700: '#8E5160',
  800: '#723F4C',
  900: '#57303A',
};

// Signature brand gradient (buttons, progress bars)
export const brandGradient = `linear-gradient(45deg, ${brand[600]} 30%, ${brand[400]} 90%)`;
export const brandGradientHover = `linear-gradient(45deg, ${brand[700]} 30%, ${brand[500]} 90%)`;

const theme = createTheme({
  palette: {
    primary: {
      main: brand[500],
      light: brand[300],
      dark: brand[700],
      contrastText: '#ffffff',
    },
    secondary: {
      main: brand[800],
      light: brand[600],
      dark: brand[900],
      contrastText: '#ffffff',
    },
    info: {
      main: brand[600],
      light: brand[100],
      dark: brand[800],
      contrastText: '#ffffff',
    },
    background: {
      default: brand[50],
      paper: '#ffffff',
    },
  },
  typography: {
    fontFamily: [
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'Roboto',
      '"Helvetica Neue"',
      'Arial',
      'sans-serif',
    ].join(','),
    h4: {
      fontWeight: 600,
    },
    h5: {
      fontWeight: 600,
    },
    h6: {
      fontWeight: 600,
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
        },
      },
    },
  },
});

export default theme;