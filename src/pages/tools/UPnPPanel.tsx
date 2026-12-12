import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { Radio, Trash2, Wifi } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { discoverUpnpGateway, forwardServerPorts, removeServerPortForwards } from '../../utils/tauri';
import { useServerStore } from '../../stores/serverStore';
import { Button } from '../../ui/Button';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink';

// Opens a server's ports on the router with UPnP, so players outside the network can join.
export default function UPnPPanel() {
    const { t } = useTranslation();
    const servers = useServerStore((s) => s.servers);
    const activeServer = useServerStore((s) => s.activeServer);
    const [picked, setPicked] = useState<number | null>(null);
    const server = servers.find((s) => s.id === (picked ?? activeServer?.id)) ?? servers[0];

    const discover = useMutation({ mutationFn: discoverUpnpGateway });
    const forward = useMutation({
        mutationFn: (id: number) => forwardServerPorts(id),
        onSuccess: (r) => (r.all_success ? toast.success(t('upnpView.forwarded', 'Ports opened')) : toast.error(t('upnpView.someFailed', 'Some ports could not be opened'))),
        onError: (err) => toast.error(t('upnpView.forwardFailed', { message: String(err), defaultValue: 'Could not open the ports: {{message}}' })),
    });
    const remove = useMutation({
        mutationFn: (id: number) => removeServerPortForwards(id),
        onSuccess: () => { forward.reset(); toast.success(t('upnpView.removed', 'Ports closed')); },
        onError: (err) => toast.error(t('upnpView.removeFailed', { message: String(err), defaultValue: 'Could not close the ports: {{message}}' })),
    });
    const gateway = forward.data?.gateway ?? discover.data;
    const ports = server ? [
        [t('upnpView.game', 'Game'), server.ports.gamePort, 'UDP'],
        [t('upnpView.query', 'Query'), server.ports.queryPort, 'UDP'],
        [t('upnpView.rcon', 'RCON'), server.ports.rconPort, 'TCP'],
    ] as const : [];

    return (
        <div className="shell font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('upnpView.title', 'UPnP port forwarding')}</h1>
            <p className="mt-1 max-w-prose text-ink-dim">
                {t('upnpView.intro', 'Asks your router to forward a server\'s ports to this PC, so players outside your network can join. The router must have UPnP turned on. The forwarding lasts 24 hours unless you close it before.')}
            </p>

            <section aria-labelledby="upnp-router" className="mt-6 rounded-lg border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-3">
                    <h2 id="upnp-router" className="mr-auto font-semibold">{t('upnpView.router', 'Router')}</h2>
                    <Button icon={<Wifi aria-hidden className="size-4" />} loading={discover.isPending} onClick={() => discover.mutate()}>
                        {t('upnpView.discover', 'Find router')}
                    </Button>
                </div>
                {discover.isError && <p role="alert" className="mt-2 text-state-err">{t('upnpView.discoverFailed', { message: String(discover.error), defaultValue: 'No UPnP router found: {{message}}' })}</p>}
                {gateway ? (
                    <dl className="mt-3 grid gap-x-6 gap-y-1 text-small sm:grid-cols-[auto_1fr]">
                        <dt className="text-ink-dim">{t('upnpView.address', 'Router address')}</dt>
                        <dd className="font-code">{gateway.gateway_address}</dd>
                        <dt className="text-ink-dim">{t('upnpView.publicIp', 'Public IP')}</dt>
                        <dd className="font-code">{gateway.external_ip}</dd>
                    </dl>
                ) : !discover.isError && <p className="mt-2 text-small text-ink-dim">{t('upnpView.notChecked', 'Not checked yet.')}</p>}
            </section>

            <section aria-labelledby="upnp-ports" className="mt-4 rounded-lg border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-3">
                    <h2 id="upnp-ports" className="mr-auto font-semibold">{t('upnpView.ports', 'Server ports')}</h2>
                    <select aria-label={t('upnpView.server', 'Server')} className={FIELD} value={server?.id ?? ''}
                        onChange={(e) => { setPicked(Number(e.target.value)); forward.reset(); }}>
                        {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>

                {server ? (
                    <>
                        <table className="mt-3 w-full max-w-lg text-small">
                            <thead className="text-ink-dim">
                                <tr>
                                    <th className="py-1 text-left font-normal">{t('upnpView.port', 'Port')}</th>
                                    <th className="py-1 text-left font-normal">{t('upnpView.number', 'Number')}</th>
                                    <th className="py-1 text-left font-normal">{t('upnpView.protocol', 'Protocol')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ports.map(([name, port, protocol]) => (
                                    <tr key={name} className="border-t border-line">
                                        <td className="py-1.5">{name}</td>
                                        <td className="py-1.5 font-code">{port}</td>
                                        <td className="py-1.5 text-ink-dim">{protocol}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {forward.data && (
                            <ul aria-label={t('upnpView.results', 'Result')} className="mt-3 text-small">
                                {forward.data.mappings.map((m) => (
                                    <li key={`${m.protocol}${m.port}`} className={m.success ? 'text-state-run' : 'text-state-err'}>
                                        {m.success
                                            ? t('upnpView.mappingOk', { protocol: m.protocol, port: m.port, defaultValue: '{{protocol}} {{port}}: open' })
                                            : t('upnpView.mappingFailed', { protocol: m.protocol, port: m.port, message: m.error ?? '', defaultValue: '{{protocol}} {{port}}: failed. {{message}}' })}
                                    </li>
                                ))}
                            </ul>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                            <Button variant="primary" icon={<Radio aria-hidden className="size-4" />} loading={forward.isPending} onClick={() => forward.mutate(server.id)}>
                                {t('upnpView.forward', 'Open ports')}
                            </Button>
                            <Button variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} loading={remove.isPending} onClick={() => remove.mutate(server.id)}>
                                {t('upnpView.remove', 'Close ports')}
                            </Button>
                        </div>
                    </>
                ) : <p className="mt-2 text-ink-dim">{t('upnpView.noServers', 'There are no servers yet.')}</p>}
            </section>
        </div>
    );
}
