-- Optional local loader presentation. Do not replace the native boot routine.
local core = require("core")
local menu = require("menu")
local config = require("config")
local hook = require("hook")
local screen = require("screen")
local lang = loader.getenv("tribo_locale") or "en-US"
local messages = {
    ["pt-BR"] = {"Carregar kernel", "Kernel carregado", "Modulos processados", "Diagnostico", "Ativo", "Desativado", "Iniciar Tribo OS", "Instalar Tribo OS"},
    ["en-US"] = {"Loading kernel", "Kernel loaded", "Modules processed", "Diagnostics", "On", "Off", "Start Tribo OS", "Install Tribo OS"},
    ["es-ES"] = {"Cargando kernel", "Kernel cargado", "Modulos procesados", "Diagnostico", "Activo", "Desactivado", "Iniciar Tribo OS", "Instalar Tribo OS"},
}
if not messages[lang] then lang = "en-US" end
local m = messages[lang]
-- Native vt requires RGBA and clips full-frame images poorly on some GOPs.
-- Select only an image smaller than the actual framebuffer; the source art
-- remains untouched and is separately rendered by the later X11 splash.
local native_width = 400
local screen_width = tonumber(loader.getenv("screen.width")) or 0
local screen_height = tonumber(loader.getenv("screen.height")) or 0
for _, width in ipairs({1600, 1280, 960, 640, 400}) do
    if screen_width >= width + 32 and screen_height >= width*9/16 + 32 then
        native_width = width
        break
    end
end
if screen_width > 0 and screen_height > 0 then
    local kind = loader.getenv("tribo_media") == "YES" and "installer" or "boot"
    loader.setenv("splash", "/boot/images/tribo/native/" .. kind .. "-" .. native_width .. ".png")
    loader.setenv("shutdown_splash", "/boot/images/tribo/native/shutdown-" .. native_width .. ".png")
end
local diagnostic = false
local graphical = false
local function stage(n)
    if diagnostic or graphical then return end
    -- A count of observed loader milestones, not a percentage of OS startup.
    pcall(function()
        screen.setcursor(4, 24)
        printc("[" .. string.rep("=", n*8) .. string.rep("-", (3-n)*8) .. "] " .. m[n])
        screen.defcursor()
    end)
end
local entries = menu.welcome.all_entries
entries.multi_user.name = function()
    return (loader.getenv("tribo_media") == "YES" and m[8] or m[7]) .. " [Enter]"
end
entries.vendor = {
    entry_type = core.MENU_ENTRY,
    name = function() return m[4] .. " [F1/D]: " .. (diagnostic and m[5] or m[6]) end,
    func = function()
        diagnostic = not diagnostic
        core.setVerbose(diagnostic)
        loader.setenv("boot_mute", diagnostic and "NO" or "YES")
    end,
    alias = {"d", "D"},
}
-- Keep the normal loader available for BIOS, recovery, and all graphics failures.
local native_run = menu.run
local function read_key()
    local key = io.getchar()
    if key ~= 27 then return key end
    local sequence = ""
    for _ = 1, 10 do
        if io.ischar() then
            sequence = sequence .. string.char(io.getchar())
            if sequence == "OP" or sequence == "[M" or sequence == "[[A" or sequence == "[11~" then
                return "f1"
            elseif sequence == "[A" or sequence == "OA" then
                return "up"
            elseif sequence == "[B" or sequence == "OB" then
                return "down"
            end
            if #sequence >= 4 then break end
        else
            loader.delay(10000)
        end
    end
    return 27
end
local function native_menu()
    local original_getchar = io.getchar
    local function get()
        io.getchar = original_getchar
        local key = read_key()
        io.getchar = get
        if key == "f1" then return string.byte("d") end
        if type(key) ~= "number" then return 0 end
        return key
    end
    io.getchar = get
    local ok, result = pcall(native_run)
    io.getchar = original_getchar
    if not ok then error(result) end
    return result
end
local function show_image(path)
    if not (core.isFramebufferConsole() and gfx and gfx.fb_putimage) then return false end
    local w = tonumber(loader.getenv("screen.width")) or 0
    local h = tonumber(loader.getenv("screen.height")) or 0
    if w < 640 or h < 360 then return false end
    -- The terminal image API also marks cells, preserving the full graphical
    -- selector when the firmware redraws the console. The native menu remains
    -- the fallback if no image could be painted.
    if gfx.term_putimage then
        -- x1=0 preserves the artwork aspect ratio. An explicit right
        -- boundary was rejected by the native PNG renderer in QEMU.
        local ok, result = pcall(gfx.term_putimage, path, 5, 2, 0, 25, 0)
        if ok and result then return true end
        ok, result = pcall(gfx.term_putimage, path, 1, 1, 0, 24, 0)
        if ok and result then return true end
    end
    return false
end
local function selector()
    if not core.isUEFIBoot() or not core.isFramebufferConsole() then return false end
    local kind = loader.getenv("tribo_media") == "YES" and "installer" or "boot"
    local chosen = 1
    local delay = loader.getenv("autoboot_delay") or "4"
    local timeout = tonumber(delay)
    local deadline = timeout and (loader.time()+(timeout>=0 and timeout or 0))
    local function draw()
        local path = "/boot/images/tribo/menu/" .. kind .. "-" .. lang .. "-" ..
            chosen .. "-" .. (diagnostic and "1" or "0") .. ".png"
        return show_image(path)
    end
    screen.clear()
    if not draw() then return false end
    graphical = true
    local function launch()
        core.setSingleUser(false)
        -- Mute only the native loader during a graphical, non-diagnostic boot.
        -- The stock UEFI loader still passes the framebuffer and RB_MUTE to
        -- the kernel. If loading returns, restore the console for recovery.
        local console = loader.getenv("console")
        local quiet = not diagnostic and console ~= nil
        if quiet then loader.setenv("console", "nullconsole") end
        local ok, reason = pcall(core.boot)
        if quiet then loader.setenv("console", console) end
        graphical = false
        screen.clear()
        print("Tribo OS: startup did not complete. Use diagnostics or the loader console.")
        if not ok then print(tostring(reason)) end
        return false
    end
    while true do
        if deadline and loader.time() >= deadline then return launch() end
        if io.ischar() then
            local key = read_key()
            deadline = nil
            if key == 27 then
                loader.setenv("autoboot_delay","NO")
                screen.clear()
                graphical = false
                return true
            elseif key == "f1" or key == string.byte("d") or key == string.byte("D") then
                entries.vendor.func()
            elseif key == "up" then chosen = (chosen+2)%4+1
            elseif key == "down" then chosen = chosen%4+1
            elseif type(key) == "number" and key >= 49 and key <= 52 then chosen = key - 48
            elseif key == 13 then
                if chosen == 1 then return launch()
                elseif chosen == 2 then entries.vendor.func()
                elseif chosen == 3 then
                    loader.setenv("autoboot_delay","NO")
                    graphical = false
                    native_menu()
                    return true
                else
                    loader.setenv("autoboot_delay","NO")
                    screen.clear()
                    graphical = false
                    return true
                end
            end
            if not draw() then graphical = false; return false end
        end
        loader.delay(50000)
    end
end
menu.run = function()
    local ok, used = pcall(selector)
    if ok and used then return end
    if not ok then loader.setenv("tribo_selector_error", tostring(used)) end
    graphical = false
    return native_menu()
end
local loadelf = config.loadelf
config.loadelf = function(...)
    stage(1)
    return loadelf(...)
end
hook.register("kernel.loaded", function() stage(2) end)
hook.register("modules.loaded", function() stage(3) end)
