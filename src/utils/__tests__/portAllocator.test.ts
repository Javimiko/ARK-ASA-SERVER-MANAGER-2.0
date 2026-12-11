import { describe, it, expect } from 'vitest';
import { serversUsingPorts } from '../portAllocator';

describe('serversUsingPorts', () => {
    const servers = [
        { name: 'Astraeos', ports: { gamePort: 7782, queryPort: 27022, rconPort: 27022 } },
        { name: 'Island', ports: { gamePort: 7780, queryPort: 27018, rconPort: 27023 } },
    ];

    it('names every server that shares any port, whatever the role', () => {
        expect(serversUsingPorts({ gamePort: 7782, queryPort: 27022, rconPort: 27022 }, servers)).toEqual(['Astraeos']);
        expect(serversUsingPorts({ gamePort: 7790, queryPort: 27023, rconPort: 27022 }, servers)).toEqual(['Astraeos', 'Island']);
    });

    it('is empty when the ports are free', () => {
        expect(serversUsingPorts({ gamePort: 7800, queryPort: 27030, rconPort: 27035 }, servers)).toEqual([]);
    });
});
