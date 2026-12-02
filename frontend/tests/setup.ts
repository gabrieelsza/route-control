import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { clearConnectionState } from '../src/services/connectionState';

afterEach(() => {
  clearConnectionState();
});
