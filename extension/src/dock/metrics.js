/*
 * Pad2PS Dock — amostragem de recursos do sistema.
 *
 * Modelo do deepin-system-monitor, sem depender de libgtop: tudo sai de /proc.
 * CPU, memória e rede são lidos com `load_contents_async`, então o Shell nunca
 * trava esperando o disco. A lista de processos usa /proc/<pid>/stat (duas
 * amostras para o percentual de CPU) e só encerra processos do próprio usuário.
 *
 * GPL-3.0-or-later.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const PAGE_SIZE = 4096;
const PROCESS_LIMIT = 8;

let cachedUid = null;

function bytesToString(bytes) {
    if (!bytes)
        return null;

    if (typeof TextDecoder === 'function')
        return new TextDecoder('utf-8').decode(bytes);

    let text = '';
    for (let index = 0; index < bytes.length; index++)
        text += String.fromCharCode(bytes[index]);
    return text;
}

/** Leitura assíncrona: nada bloqueia a thread principal do Shell. */
function loadAsync(path) {
    return new Promise(resolve => {
        Gio.File.new_for_path(path).load_contents_async(null, (source, result) => {
            try {
                const [, bytes] = source.load_contents_finish(result);
                resolve(bytesToString(bytes));
            } catch {
                resolve(null);
            }
        });
    });
}

function loadSync(path) {
    try {
        const [ok, bytes] = GLib.file_get_contents(path);
        return ok ? bytesToString(bytes) : null;
    } catch {
        return null;
    }
}

function currentUid() {
    if (cachedUid !== null)
        return cachedUid;

    try {
        const info = Gio.File.new_for_path('/proc/self')
            .query_info('unix::uid', Gio.FileQueryInfoFlags.NONE, null);
        cachedUid = info.get_attribute_uint32('unix::uid');
    } catch {
        cachedUid = -1;
    }
    return cachedUid;
}

function ownsPid(pid) {
    try {
        const info = Gio.File.new_for_path(`/proc/${pid}`)
            .query_info('unix::uid', Gio.FileQueryInfoFlags.NONE, null);
        return info.get_attribute_uint32('unix::uid') === currentUid();
    } catch {
        return false;
    }
}

export class SystemSampler {
    constructor() {
        this._cpuTotal = 0;
        this._cpuIdle = 0;
        this._tickDelta = 0;
        this._ncpu = Math.max(1, GLib.get_num_processors());
        this._busy = false;

        this._ticks = new Map();

        this._rx = 0;
        this._tx = 0;
        this._netStamp = 0;

        this.cpu = 0;
        this.memory = 0;
        this.memoryUsedMb = 0;
        this.memoryTotalMb = 0;
        this.swap = 0;
        this.download = 0;
        this.upload = 0;
        this.processes = [];
    }

    /**
     * Amostra /proc de forma assíncrona.
     * @param {object} options { processes, onDone }
     * @returns {Promise<boolean>} false se já havia uma amostra em andamento
     */
    async sample({ processes = false, onDone = null } = {}) {
        if (this._busy)
            return false;

        this._busy = true;
        try {
            const [stat, meminfo, netdev] = await Promise.all([
                loadAsync('/proc/stat'),
                loadAsync('/proc/meminfo'),
                loadAsync('/proc/net/dev'),
            ]);

            if (stat)
                this._readCpu(stat);
            if (meminfo)
                this._readMemory(meminfo);
            if (netdev)
                this._readNetwork(netdev);
            if (processes)
                this._readProcesses();

            onDone?.(this);
            return true;
        } finally {
            this._busy = false;
        }
    }

    /* --------------------------------------------------------------- /proc */

    _readCpu(stat) {
        const line = stat.split('\n', 1)[0];
        if (!line || !line.startsWith('cpu'))
            return;

        const fields = line.trim().split(/\s+/).slice(1).map(Number);
        if (fields.length < 5)
            return;

        const total = fields.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
        const idle = (fields[3] ?? 0) + (fields[4] ?? 0);

        if (this._cpuTotal > 0) {
            const totalDelta = total - this._cpuTotal;
            const idleDelta = idle - this._cpuIdle;
            if (totalDelta > 0) {
                this.cpu = Math.min(100, Math.max(0, (1 - idleDelta / totalDelta) * 100));
                this._tickDelta = totalDelta;
            }
        }

        this._cpuTotal = total;
        this._cpuIdle = idle;
    }

    _readMemory(meminfo) {
        const values = new Map();
        for (const line of meminfo.split('\n')) {
            const match = /^(\w+):\s+(\d+)/.exec(line);
            if (match)
                values.set(match[1], Number(match[2]));
        }

        const total = values.get('MemTotal') ?? 0;
        const available = values.get('MemAvailable') ?? values.get('MemFree') ?? 0;
        const swapTotal = values.get('SwapTotal') ?? 0;
        const swapFree = values.get('SwapFree') ?? 0;

        if (total <= 0)
            return;

        this.memoryTotalMb = total / 1024;
        this.memoryUsedMb = (total - available) / 1024;
        this.memory = Math.min(100, Math.max(0, ((total - available) / total) * 100));
        this.swap = swapTotal > 0
            ? Math.min(100, Math.max(0, ((swapTotal - swapFree) / swapTotal) * 100))
            : 0;
    }

    _readNetwork(netdev) {
        let rx = 0;
        let tx = 0;

        for (const line of netdev.split('\n')) {
            const match = /^\s*([^:]+):\s*(.*)$/.exec(line);
            if (!match)
                continue;

            const name = match[1].trim();
            if (name === 'lo')
                continue;

            const fields = match[2].trim().split(/\s+/).map(Number);
            if (fields.length < 9)
                continue;

            rx += fields[0] || 0;
            tx += fields[8] || 0;
        }

        const now = GLib.get_monotonic_time();
        if (this._netStamp > 0 && now > this._netStamp) {
            const seconds = (now - this._netStamp) / 1e6;
            this.download = Math.max(0, (rx - this._rx) / seconds);
            this.upload = Math.max(0, (tx - this._tx) / seconds);
        }

        this._rx = rx;
        this._tx = tx;
        this._netStamp = now;
    }

    _readProcesses() {
        let directory;
        try {
            directory = GLib.Dir.open('/proc', 0);
        } catch (error) {
            console.warn(`[Pad2PS Dock] /proc: ${error.message}`);
            return;
        }

        const totalDelta = this._tickDelta;
        const ncpu = this._ncpu;
        const seen = new Set();
        const list = [];

        let name;
        while ((name = directory.read_name()) !== null) {
            if (!/^\d+$/.test(name))
                continue;

            const pid = Number(name);
            const raw = loadSync(`/proc/${pid}/stat`);
            if (!raw)
                continue;

            const open = raw.indexOf('(');
            const close = raw.lastIndexOf(')');
            if (open < 0 || close < 0)
                continue;

            const command = raw.slice(open + 1, close);
            const fields = raw.slice(close + 1).trim().split(/\s+/);
            if (fields.length < 22)
                continue;

            const ticks = (Number(fields[11]) || 0) + (Number(fields[12]) || 0);
            const rssPages = Number(fields[21]) || 0;
            const previous = this._ticks.get(pid) ?? ticks;

            this._ticks.set(pid, ticks);
            seen.add(pid);

            const cpu = totalDelta > 0 ? ((ticks - previous) / totalDelta) * 100 * ncpu : 0;

            list.push({
                pid,
                name: command,
                cpu: Math.max(0, Math.min(100 * ncpu, cpu)),
                memory: (rssPages * PAGE_SIZE) / (1024 * 1024),
            });
        }

        try {
            directory.close();
        } catch {
            /* já fechado */
        }

        for (const pid of [...this._ticks.keys()]) {
            if (!seen.has(pid))
                this._ticks.delete(pid);
        }

        list.sort((a, b) => b.cpu - a.cpu || b.memory - a.memory);

        this.processes = list.slice(0, PROCESS_LIMIT).map(entry => ({
            ...entry,
            owned: ownsPid(entry.pid),
        }));
    }
}

/** Encerra um processo com SIGTERM (só o próprio usuário consegue). */
export function terminateProcess(pid) {
    if (!Number.isInteger(pid) || pid <= 1)
        return false;

    try {
        GLib.spawn_command_line_async(`kill -TERM ${pid}`);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] encerrar ${pid}: ${error.message}`);
        return false;
    }
}
