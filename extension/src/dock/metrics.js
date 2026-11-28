// Amostragem de CPU/RAM direto de /proc, sem bibliotecas externas.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const STAT = '/proc/stat';
const MEMINFO = '/proc/meminfo';
const PROCESSES = '/proc';

function loadTextAsync(path, fallback) {
    return new Promise(resolve => {
        const file = Gio.File.new_for_path(path);
        file.load_contents_async(null, (source, result) => {
            try {
                const [, contents] = source.load_contents_finish(result);
                resolve(new TextDecoder('utf-8').decode(contents));
            } catch (e) {
                resolve(fallback);
            }
        });
    });
}

export function parseCpu(text) {
    const line = String(text).split('\n').find(entry => entry.startsWith('cpu '));
    if (!line)
        return null;
    const parts = line.trim().split(/\s+/).slice(1).map(Number);
    const idle = (parts[3] ?? 0) + (parts[4] ?? 0);
    const total = parts.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
    return {idle, total};
}

export function parseMemory(text) {
    const values = {};
    for (const line of String(text).split('\n')) {
        const match = /^(\w+):\s+(\d+)\s*kB/.exec(line.trim());
        if (match)
            values[match[1]] = Number(match[2]) * 1024;
    }
    const total = values.MemTotal ?? 0;
    const available = values.MemAvailable ?? values.MemFree ?? 0;
    return {total, used: Math.max(0, total - available)};
}

export class SystemMetrics {
    constructor(interval = 2) {
        this._interval = interval;
        this._timer = 0;
        this._lastCpu = null;
        this._latest = {cpu: 0, ramUsed: 0, ramTotal: 0, load: [0, 0, 0], processes: []};
        this._sampling = false;
    }

    get latest() {
        return this._latest;
    }

    start() {
        this.stop();
        this.sample();
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, this._interval, () => {
            this.sample();
            return GLib.SOURCE_CONTINUE;
        });
    }

    stop() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
    }

    async sample(withProcesses = false) {
        if (this._sampling)
            return;
        this._sampling = true;
        try {
            const [stat, meminfo] = await Promise.all([
                loadTextAsync(STAT, ''),
                loadTextAsync(MEMINFO, ''),
            ]);
            const cpu = parseCpu(stat);
            if (cpu && this._lastCpu) {
                const totalDelta = cpu.total - this._lastCpu.total;
                const idleDelta = cpu.idle - this._lastCpu.idle;
                if (totalDelta > 0)
                    this._latest.cpu = Math.max(0, Math.min(100,
                        Math.round((1 - idleDelta / totalDelta) * 100)));
            }
            if (cpu)
                this._lastCpu = cpu;

            const mem = parseMemory(meminfo);
            this._latest.ramUsed = mem.used;
            this._latest.ramTotal = mem.total;
            this._latest.load = readLoad();
            if (withProcesses)
                this._latest.processes = await this._readProcesses();
        } finally {
            this._sampling = false;
        }
    }

    async _readProcesses() {
        const dir = Gio.File.new_for_path(PROCESSES);
        let children = [];
        try {
            children = await new Promise(resolve => {
                dir.enumerate_children_async(
                    'standard::name,standard::type',
                    Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, null,
                    (source, result) => {
                        try {
                            resolve(source.enumerate_children_finish(result));
                        } catch (e) {
                            resolve(null);
                        }
                    });
            });
        } catch (e) {
            return [];
        }
        if (!children)
            return [];

        const entries = [];
        try {
            let info;
            while ((info = await new Promise(resolve => {
                children.next_files_async(32, GLib.PRIORITY_DEFAULT, null, (source, result) => {
                    try {
                        resolve(source.next_files_finish(result));
                    } catch (e) {
                        resolve([]);
                    }
                });
            })).length > 0) {
                for (const fileInfo of info) {
                    const name = fileInfo.get_name();
                    if (!/^\d+$/.test(name))
                        continue;
                    entries.push(Number(name));
                }
                if (entries.length > 200)
                    break;
            }
        } catch (e) {
            /* enumeration aborted */
        } finally {
            try {
                await new Promise(resolve => children.close_async(GLib.PRIORITY_DEFAULT, null,
                    (source, result) => {
                        try {
                            source.close_finish(result);
                        } catch (e) {
                            /* ignore */
                        }
                        resolve();
                    }));
            } catch (e) {
                /* ignore */
            }
        }

        const processes = await Promise.all(entries.slice(0, 200).map(pid => this._readProcess(pid)));
        return processes
            .filter(Boolean)
            .sort((a, b) => b.cpu - a.cpu)
            .slice(0, 8);
    }

    _readProcess(pid) {
        return new Promise(resolve => {
            const file = Gio.File.new_for_path(`${PROCESSES}/${pid}/stat`);
            file.load_contents_async(null, (source, result) => {
                try {
                    const [, contents] = source.load_contents_finish(result);
                    const text = new TextDecoder('utf-8').decode(contents);
                    const close = text.lastIndexOf(')');
                    const name = text.slice(text.indexOf('(') + 1, close);
                    const fields = text.slice(close + 2).split(' ');
                    const user = Number(fields[11] ?? 0);
                    const system = Number(fields[12] ?? 0);
                    resolve({pid, name, cpu: user + system});
                } catch (e) {
                    resolve(null);
                }
            });
        });
    }
}

function readLoad() {
    try {
        const [ok, contents] = Gio.File.new_for_path('/proc/loadavg').load_contents(null);
        if (!ok)
            return [0, 0, 0];
        return new TextDecoder('utf-8').decode(contents).trim().split(/\s+/).slice(0, 3).map(Number);
    } catch (e) {
        return [0, 0, 0];
    }
}

export function formatBytes(bytes) {
    if (!bytes || bytes < 0)
        return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024)
        return `${(mb / 1024).toFixed(1)} GB`;
    return `${Math.round(mb)} MB`;
}

export function killProcess(pid, signal = 'TERM') {
    try {
        Gio.Subprocess.new(['kill', `-${signal}`, String(pid)], Gio.SubprocessFlags.NONE);
        return true;
    } catch (e) {
        logError(e, `Pad2PS: não foi possível encerrar ${pid}`);
        return false;
    }
}
