import './boot';
import '../../../../design-system/project/components/bundle.js';
import '../../../../design-system/project/components/bundle.css';
import './tokens.css';
import './app-base.css';
import './app-layout.css';
import './app-small.css';
import './app-host.css';

const ds = window.Scheduler;

// Layout comes from the design system and ds/app-*.css, which use only tokens and its classes:
// @rule R-UX-023
// @rule R-UX-027
// @rule R-UX-028
// @rule R-UX-029
// @rule R-UX-030
// @rule R-UX-037

export const {
  Button,
  CheckInCode,
  GlassSurface,
  NavBar,
  SlotCard,
  StatusBadge,
  TextField,
  WarningBanner,
} = ds;
export type {
  SlotCardAction,
  SlotStatus,
} from '../../../../design-system/project/components/index';
