# replit.md

## Overview

This is a React-based widget application called "widget-ai" built with Vite as the build tool. The project appears to be in early development stages, with the core infrastructure set up but minimal application logic implemented. Based on the attached assets, the application seems intended to parse and display airline crew scheduling/time data (monthly flight hours, pay calculations, vacation tracking, etc.).

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 19.2 with JSX
- **Build Tool**: Vite (using rolldown-vite@7.2.5 for faster builds)
- **Styling**: Tailwind CSS 3.4 with PostCSS and Autoprefixer
- **Icons**: Lucide React for iconography
- **Module System**: ES Modules (type: "module" in package.json)

### Project Structure
```
widget-ai/
├── src/           # React application source code
├── public/        # Static assets
├── index.html     # Entry HTML file
├── vite.config.js # Vite configuration
├── tailwind.config.js # Tailwind CSS configuration
└── postcss.config.js  # PostCSS configuration
```

### Development Server
- Configured to run on host `0.0.0.0` port `5000`
- All hosts allowed for external access (important for Replit environment)

### Code Quality
- ESLint configured with React Hooks and React Refresh plugins
- Unused variable warnings configured to ignore capitalized variables (component pattern)

## External Dependencies

### Core Dependencies
| Package | Purpose |
|---------|---------|
| react, react-dom | UI framework |
| lucide-react | Icon library |

### Development Dependencies
| Package | Purpose |
|---------|---------|
| vite (rolldown-vite) | Build tool and dev server |
| tailwindcss | Utility-first CSS framework |
| postcss, autoprefixer | CSS processing |
| eslint + plugins | Code linting |

### Data Sources
- The attached asset file suggests integration with airline crew scheduling systems (appears to be Delta Air Lines format based on structure)
- Data includes: flight rotations, block hours, pay time calculations, vacation tracking, and bank time management
- No database or API integrations currently implemented

### Notes for Development
- No backend currently exists - may need to add Express/Node.js server or API routes
- No database configured - consider adding if data persistence is needed
- The parsing logic for the crew scheduling text format will need to be implemented