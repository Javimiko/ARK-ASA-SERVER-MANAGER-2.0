import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { TFunction } from 'i18next';

const tauri = vi.hoisted(() => ({ checkPortConflicts: vi.fn(), startServer: vi.fn() }));
vi.mock('../tauri', () => tauri);

import { startServerChecked } from '../serverActions';

const t = ((_key: string, opts: { defaultValue: string }) => opts.defaultValue) as unknown as TFunction;
const confirm = vi.fn();

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('window', { confirm });
});

const conflict = (is_running: boolean) => ({
    has_active_conflicts: is_running,
    has_inactive_conflicts: !is_running,
    conflicts: [{ port_type: 'Game', port_number: 7777, conflicting_server_name: 'Ragnarok', is_running }],
});

describe('startServerChecked', () => {
    it('starts without asking when no running server shares a port', async () => {
        tauri.checkPortConflicts.mockResolvedValue(conflict(false));
        expect(await startServerChecked(1, t)).toBe(true);
        expect(confirm).not.toHaveBeenCalled();
        expect(tauri.startServer).toHaveBeenCalledWith(1);
    });

    it('does not start when the user cancels a running conflict', async () => {
        tauri.checkPortConflicts.mockResolvedValue(conflict(true));
        confirm.mockReturnValue(false);
        expect(await startServerChecked(1, t)).toBe(false);
        expect(tauri.startServer).not.toHaveBeenCalled();
    });

    it('starts anyway when the conflict check itself fails', async () => {
        tauri.checkPortConflicts.mockRejectedValue('db locked');
        expect(await startServerChecked(1, t)).toBe(true);
        expect(tauri.startServer).toHaveBeenCalledWith(1);
    });
});
