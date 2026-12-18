/*
 * tribo-guard — Monitor de Emergência Nativo do Tribo OS (Ctrl+Alt+Del / Ctrl+Shift+Esc)
 *
 * 100% C puro + Xlib 2D por software (ZERO GPU, ZERO OpenGL, ZERO Qt/GTK).
 * Roda diretamente no Xorg em paralelo ao Firefox Kiosk (~1.5 MB RAM).
 *
 * Compilar no FreeBSD:
 *   cc -O2 -Wall -o /usr/local/bin/tribo-guard tribo_guard.c \
 *      -I/usr/local/include -L/usr/local/lib -lX11
 *
 * Uso:
 *   tribo-guard --daemon   (escuta Ctrl+Alt+Del e Ctrl+Shift+Esc globalmente)
 *   tribo-guard --show     (abre a janela imediatamente para inspeção)
 */

#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/keysym.h>
#include <ctype.h>
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/select.h>
#include <sys/time.h>
#include <unistd.h>

#define WIN_W 900
#define WIN_H 560
#define MAX_PROCS 18

typedef struct {
    int pid;
    float pcpu;
    float pmem;
    long rss_kb;
    char cmd[128];
} ProcInfo;

static Display *dpy = NULL;
static int screen_num = 0;
static Window root_win;
static Window win = 0;
static GC gc;
static XFontStruct *font = NULL;

static int visible = 0;
static int sort_by_mem = 0; /* 0 = CPU, 1 = RAM */
static int selected = 0;
static int proc_count = 0;
static ProcInfo procs[MAX_PROCS];

static int srv_api_ok = 0;
static int srv_web_ok = 0;
static int srv_ff_ok = 0;
static char status_msg[192] = "Use Setas (cima/baixo) para navegar. [K] Matar  [R] Reiniciar Firefox  [S] Reiniciar API  [Esc] Fechar";
static int confirm_reboot = 0;

static unsigned long c_bg, c_panel, c_border, c_text, c_muted, c_accent, c_sel, c_ok, c_warn, c_danger;

static unsigned long alloc_hex(const char *hex) {
    XColor col;
    Colormap cmap = DefaultColormap(dpy, screen_num);
    if (XParseColor(dpy, cmap, hex, &col) && XAllocColor(dpy, cmap, &col)) {
        return col.pixel;
    }
    return WhitePixel(dpy, screen_num);
}

static int check_port_or_proc(const char *cmd) {
    int rc = system(cmd);
    return rc == 0 ? 1 : 0;
}

static void refresh_data(void) {
    const char *ps_cmd = sort_by_mem
        ? "ps -axo pid,pcpu,pmem,rss,comm,args | awk 'NR>1' | sort -k3,3nr | head -n 18"
        : "ps -axo pid,pcpu,pmem,rss,comm,args | awk 'NR>1' | sort -k2,2nr | head -n 18";

    FILE *fp = popen(ps_cmd, "r");
    proc_count = 0;
    if (fp) {
        char line[512];
        while (proc_count < MAX_PROCS && fgets(line, sizeof(line), fp)) {
            int pid = 0;
            float pcpu = 0.0f, pmem = 0.0f;
            long rss = 0;
            char comm[64] = {0};
            char *p = line;
            while (*p && isspace((unsigned char)*p)) p++;
            if (sscanf(p, "%d %f %f %ld %63s", &pid, &pcpu, &pmem, &rss, comm) >= 5) {
                /* Extrai argumentos após comm */
                char *args_start = strstr(p, comm);
                if (args_start) args_start += strlen(comm);
                while (args_start && *args_start && isspace((unsigned char)*args_start)) args_start++;

                ProcInfo *pi = &procs[proc_count++];
                pi->pid = pid;
                pi->pcpu = pcpu;
                pi->pmem = pmem;
                pi->rss_kb = rss;
                if (args_start && *args_start) {
                    size_t len = strlen(args_start);
                    while (len > 0 && (args_start[len - 1] == '\n' || args_start[len - 1] == '\r')) len--;
                    if (len >= sizeof(pi->cmd)) len = sizeof(pi->cmd) - 1;
                    memcpy(pi->cmd, args_start, len);
                    pi->cmd[len] = '\0';
                } else {
                    snprintf(pi->cmd, sizeof(pi->cmd), "%s", comm);
                }
            }
        }
        pclose(fp);
    }

    if (selected >= proc_count) selected = proc_count > 0 ? proc_count - 1 : 0;
    if (selected < 0) selected = 0;

    srv_api_ok = check_port_or_proc("pgrep -f tribo_server.py >/dev/null 2>&1");
    srv_web_ok = check_port_or_proc("pgrep -f 'webapps:static' >/dev/null 2>&1");
    srv_ff_ok  = check_port_or_proc("pgrep -x firefox >/dev/null 2>&1");
}

static void draw_str(int x, int y, unsigned long color, const char *s) {
    XSetForeground(dpy, gc, color);
    XDrawString(dpy, win, gc, x, y, s, (int)strlen(s));
}

static void fill_rect(int x, int y, int w, int h, unsigned long color) {
    XSetForeground(dpy, gc, color);
    XFillRectangle(dpy, win, gc, x, y, (unsigned int)w, (unsigned int)h);
}

static void stroke_rect(int x, int y, int w, int h, unsigned long color) {
    XSetForeground(dpy, gc, color);
    XDrawRectangle(dpy, win, gc, x, y, (unsigned int)w, (unsigned int)h);
}

static void draw_ui(void) {
    if (!visible) return;

    /* Fundo principal e moldura */
    fill_rect(0, 0, WIN_W, WIN_H, c_bg);
    stroke_rect(0, 0, WIN_W - 1, WIN_H - 1, c_accent);
    stroke_rect(1, 1, WIN_W - 3, WIN_H - 3, c_border);

    /* Cabeçalho */
    fill_rect(2, 2, WIN_W - 4, 44, c_panel);
    draw_str(18, 22, c_accent, "TRIBO GUARD  //  CONSOLE DE EMERGENCIA (MODO CPU - ZERO GPU)");
    draw_str(18, 38, c_muted,  "Atalho global: Ctrl+Alt+Del ou Ctrl+Shift+Esc   |   [M] Ordenar por CPU/RAM   |   [Esc] Fechar");

    /* Barra de saúde dos serviços */
    fill_rect(14, 54, WIN_W - 28, 30, c_panel);
    stroke_rect(14, 54, WIN_W - 28, 30, c_border);
    draw_str(26, 73, c_muted, "SERVICOS:");
    draw_str(115, 73, srv_api_ok ? c_ok : c_danger, srv_api_ok ? "[OK] tribo_server :8000" : "[OFF] tribo_server :8000");
    draw_str(325, 73, srv_web_ok ? c_ok : c_danger, srv_web_ok ? "[OK] webapps :8001" : "[OFF] webapps :8001");
    draw_str(495, 73, srv_ff_ok  ? c_ok : c_warn,   srv_ff_ok  ? "[OK] firefox kiosk" : "[OFF] firefox kiosk");

    char sort_label[64];
    snprintf(sort_label, sizeof(sort_label), "ORDEM: %s", sort_by_mem ? "MEMORIA (RAM)" : "PROCESSADOR (CPU)");
    draw_str(690, 73, c_accent, sort_label);

    /* Cabeçalho da tabela de processos */
    int ty = 104;
    fill_rect(14, ty - 14, WIN_W - 28, 22, c_panel);
    draw_str(24,  ty, c_accent, "PID");
    draw_str(92,  ty, c_accent, "%CPU");
    draw_str(156, ty, c_accent, "%MEM");
    draw_str(220, ty, c_accent, "RAM (MB)");
    draw_str(310, ty, c_accent, "PROCESSO / COMANDO");

    /* Linhas da tabela */
    int row_y = ty + 24;
    for (int i = 0; i < proc_count; i++) {
        ProcInfo *p = &procs[i];
        int is_sel = (i == selected);
        if (is_sel) {
            fill_rect(14, row_y - 14, WIN_W - 28, 20, c_sel);
            stroke_rect(14, row_y - 14, WIN_W - 28, 20, c_accent);
        }

        unsigned long cpu_col = p->pcpu > 80.0f ? c_danger : (p->pcpu > 30.0f ? c_warn : c_text);
        unsigned long mem_col = p->pmem > 15.0f ? c_danger : (p->pmem > 5.0f  ? c_warn : c_text);

        char b_pid[16], b_cpu[16], b_mem[16], b_ram[20], b_cmd[82];
        snprintf(b_pid, sizeof(b_pid), "%6d", p->pid);
        snprintf(b_cpu, sizeof(b_cpu), "%5.1f%%", p->pcpu);
        snprintf(b_mem, sizeof(b_mem), "%5.1f%%", p->pmem);
        snprintf(b_ram, sizeof(b_ram), "%7.1f MB", (double)p->rss_kb / 1024.0);
        snprintf(b_cmd, sizeof(b_cmd), "%.78s", p->cmd);

        draw_str(20,  row_y, is_sel ? c_accent : c_muted, b_pid);
        draw_str(88,  row_y, cpu_col, b_cpu);
        draw_str(152, row_y, mem_col, b_mem);
        draw_str(214, row_y, mem_col, b_ram);
        draw_str(310, row_y, is_sel ? c_text : c_muted, b_cmd);
        row_y += 20;
    }

    /* Barra de ações (teclado ou clique) */
    int by = WIN_H - 76;
    fill_rect(14, by, WIN_W - 28, 34, c_panel);
    stroke_rect(14, by, WIN_W - 28, 34, c_border);

    draw_str(24,  by + 21, c_danger, "[K] Matar PID");
    draw_str(146, by + 21, c_danger, "[Shift+K] Force -9");
    draw_str(308, by + 21, c_accent, "[R] Reiniciar Firefox");
    draw_str(492, by + 21, c_ok,     "[S] Reiniciar API");
    draw_str(646, by + 21, c_warn,   "[B] Reiniciar PC");
    draw_str(796, by + 21, c_muted,  "[Esc] Sair");

    /* Barra de status / confirmação */
    fill_rect(2, WIN_H - 34, WIN_W - 4, 32, c_panel);
    draw_str(18, WIN_H - 14, confirm_reboot ? c_danger : c_text, status_msg);

    XFlush(dpy);
}

static void show_window(void) {
    if (!visible) {
        visible = 1;
        confirm_reboot = 0;
        refresh_data();
        XMapRaised(dpy, win);
        XSetInputFocus(dpy, win, RevertToPointerRoot, CurrentTime);
        XGrabKeyboard(dpy, win, True, GrabModeAsync, GrabModeAsync, CurrentTime);
        draw_ui();
    }
}

static void hide_window(void) {
    if (visible) {
        visible = 0;
        confirm_reboot = 0;
        XUngrabKeyboard(dpy, CurrentTime);
        XUnmapWindow(dpy, win);
        XFlush(dpy);
    }
}

static void action_kill_selected(int force) {
    if (proc_count <= 0 || selected < 0 || selected >= proc_count) return;
    int pid = procs[selected].pid;
    if (pid <= 1 || pid == getpid()) {
        snprintf(status_msg, sizeof(status_msg), "PID %d protegido.", pid);
        return;
    }
    int sig = force ? SIGKILL : SIGTERM;
    if (kill(pid, sig) == 0) {
        snprintf(status_msg, sizeof(status_msg), "Sinal %s enviado para PID %d (%s).",
                 force ? "SIGKILL (-9)" : "SIGTERM", pid, procs[selected].cmd);
    } else {
        snprintf(status_msg, sizeof(status_msg), "Falha ao matar PID %d: %s (pode exigir root).", pid, strerror(errno));
    }
    refresh_data();
}

static void action_restart_firefox(void) {
    snprintf(status_msg, sizeof(status_msg), "Reiniciando Firefox Kiosk (mantendo API e tmux intactos)...");
    draw_ui();
    int ignored = system("pkill -9 -x firefox >/dev/null 2>&1 || true");
    (void)ignored;
    /* Se sessao.py não relançar em 1s, o usuário ou o próprio watchdog já recupera */
    usleep(400000);
    refresh_data();
    snprintf(status_msg, sizeof(status_msg), "Firefox encerrado! A sessao Kiosk vai recarregar automaticamente.");
}

static void action_restart_api(void) {
    snprintf(status_msg, sizeof(status_msg), "Reiniciando tribo_server.py (:8000)...");
    draw_ui();
    int rc = system("sudo -n sh -c 'pkill -f tribo_server.py || true; sleep 1; daemon -f /usr/local/bin/python3.12 /usr/local/share/saci-installer/tribo_server.py' >/dev/null 2>&1");
    if (rc == 0) {
        snprintf(status_msg, sizeof(status_msg), "tribo_server.py reiniciado com sucesso.");
    } else {
        snprintf(status_msg, sizeof(status_msg), "API requer sudo NOPASSWD ou root para reiniciar automaticamente.");
    }
    refresh_data();
}

static void handle_key(XKeyEvent *kev) {
    KeySym ks = XLookupKeysym(kev, 0);
    int shift = (kev->state & ShiftMask) != 0;

    if (confirm_reboot) {
        if (ks == XK_y || ks == XK_Y || ks == XK_s || ks == XK_S) {
            snprintf(status_msg, sizeof(status_msg), "Reiniciando o computador...");
            draw_ui();
            int rc = system("sudo -n shutdown -r now >/dev/null 2>&1 || shutdown -r now >/dev/null 2>&1");
            if (rc != 0) {
                confirm_reboot = 0;
                snprintf(status_msg, sizeof(status_msg), "Sem permissao para reiniciar direto (use sudo shutdown -r now).");
            }
        } else {
            confirm_reboot = 0;
            snprintf(status_msg, sizeof(status_msg), "Reinicio cancelado.");
        }
        draw_ui();
        return;
    }

    switch (ks) {
        case XK_Escape:
        case XK_q:
        case XK_Q:
            hide_window();
            return;
        case XK_Up:
            if (selected > 0) selected--;
            break;
        case XK_Down:
            if (selected < proc_count - 1) selected++;
            break;
        case XK_m:
        case XK_M:
            sort_by_mem = !sort_by_mem;
            refresh_data();
            break;
        case XK_k:
        case XK_K:
        case XK_Delete:
            action_kill_selected(shift);
            break;
        case XK_r:
        case XK_R:
            action_restart_firefox();
            break;
        case XK_s:
        case XK_S:
            action_restart_api();
            break;
        case XK_b:
        case XK_B:
            confirm_reboot = 1;
            snprintf(status_msg, sizeof(status_msg), "CONFIRMAR REINICIO DO COMPUTADOR? Pressione [S/Y] para reiniciar ou [N/Esc] para cancelar.");
            break;
        default:
            return;
    }
    draw_ui();
}

static void handle_click(XButtonEvent *bev) {
    int x = bev->x, y = bev->y;
    /* Clique em linha da tabela */
    int table_top = 114;
    if (y >= table_top && y < table_top + proc_count * 20) {
        selected = (y - table_top) / 20;
        draw_ui();
        return;
    }
    /* Clique na barra de ações */
    int by = WIN_H - 76;
    if (y >= by && y <= by + 34) {
        if (x < 140) action_kill_selected(0);
        else if (x < 300) action_kill_selected(1);
        else if (x < 485) action_restart_firefox();
        else if (x < 640) action_restart_api();
        else if (x < 785) {
            confirm_reboot = 1;
            snprintf(status_msg, sizeof(status_msg), "CONFIRMAR REINICIO DO COMPUTADOR? Pressione [S/Y] ou [N/Esc].");
        } else {
            hide_window();
            return;
        }
        draw_ui();
    }
}

static void grab_hotkey(KeySym ks, unsigned int mods) {
    KeyCode kc = XKeysymToKeycode(dpy, ks);
    if (!kc) return;
    /* Captura com e sem CapsLock/NumLock */
    unsigned int masks[] = { 0, LockMask, Mod2Mask, LockMask | Mod2Mask };
    for (size_t i = 0; i < 4; i++) {
        XGrabKey(dpy, kc, mods | masks[i], root_win, True, GrabModeAsync, GrabModeAsync);
    }
}

static int x_error_ignore(Display *d, XErrorEvent *e) {
    (void)d; (void)e;
    return 0;
}

int main(int argc, char **argv) {
    int show_now = 0;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--show") == 0) show_now = 1;
    }

    dpy = XOpenDisplay(NULL);
    if (!dpy) {
        fprintf(stderr, "tribo-guard: nao foi possivel abrir DISPLAY X11.\n");
        return 1;
    }
    XSetErrorHandler(x_error_ignore);

    screen_num = DefaultScreen(dpy);
    root_win = RootWindow(dpy, screen_num);

    c_bg     = alloc_hex("#0d1117");
    c_panel  = alloc_hex("#161b22");
    c_border = alloc_hex("#30363d");
    c_text   = alloc_hex("#f0f6fc");
    c_muted  = alloc_hex("#8b949e");
    c_accent = alloc_hex("#f3b53f");
    c_sel    = alloc_hex("#1f2937");
    c_ok     = alloc_hex("#3fb950");
    c_warn   = alloc_hex("#d29922");
    c_danger = alloc_hex("#f85149");

    int sw = DisplayWidth(dpy, screen_num);
    int sh = DisplayHeight(dpy, screen_num);
    int wx = (sw - WIN_W) / 2;
    int wy = (sh - WIN_H) / 2;
    if (wx < 0) wx = 0;
    if (wy < 0) wy = 0;

    XSetWindowAttributes swa;
    swa.override_redirect = True; /* Sempre acima do Firefox Kiosk, sem depender de WM */
    swa.background_pixel = c_bg;
    swa.border_pixel = c_accent;
    swa.event_mask = ExposureMask | KeyPressMask | ButtonPressMask;

    win = XCreateWindow(
        dpy, root_win, wx, wy, WIN_W, WIN_H, 0,
        CopyFromParent, InputOutput, CopyFromParent,
        CWOverrideRedirect | CWBackPixel | CWBorderPixel | CWEventMask,
        &swa
    );

    gc = XCreateGC(dpy, win, 0, NULL);
    font = XLoadQueryFont(dpy, "-misc-fixed-medium-r-normal--14-*-*-*-*-*-iso8859-1");
    if (!font) font = XLoadQueryFont(dpy, "fixed");
    if (font) XSetFont(dpy, gc, font->fid);

    /* Captura global no Xorg: Ctrl+Alt+Delete e Ctrl+Shift+Escape */
    XSelectInput(dpy, root_win, KeyPressMask);
    grab_hotkey(XK_Delete, ControlMask | Mod1Mask);
    grab_hotkey(XK_Escape, ControlMask | ShiftMask);

    if (show_now) show_window();

    int xfd = ConnectionNumber(dpy);
    struct timeval last_refresh = {0, 0};

    while (1) {
        while (XPending(dpy)) {
            XEvent ev;
            XNextEvent(dpy, &ev);
            if (ev.type == KeyPress) {
                if (ev.xkey.window == root_win) {
                    if (visible) hide_window();
                    else show_window();
                } else if (ev.xkey.window == win) {
                    handle_key(&ev.xkey);
                }
            } else if (ev.type == ButtonPress && ev.xbutton.window == win) {
                handle_click(&ev.xbutton);
            } else if (ev.type == Expose && ev.xexpose.window == win) {
                draw_ui();
            }
        }

        fd_set fds;
        FD_ZERO(&fds);
        FD_SET(xfd, &fds);
        struct timeval tv = { visible ? 1 : 5, 0 };
        select(xfd + 1, &fds, NULL, NULL, &tv);

        if (visible) {
            struct timeval now;
            gettimeofday(&now, NULL);
            if (now.tv_sec - last_refresh.tv_sec >= 1) {
                last_refresh = now;
                refresh_data();
                draw_ui();
            }
        }
    }

    return 0;
}
