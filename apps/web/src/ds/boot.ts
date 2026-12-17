// The design system bundle reads React from `window`, so set it before the bundle runs.
import * as React from 'react';

(window as unknown as { React: typeof React }).React = React;
