-- Tribo OS brand for the FreeBSD Lua boot loader.
return {
        brand = {
                ascii = {
                        image = {
                                " _____     _ _              ___  ____",
                                "|_   _| __(_) |__   ___    / _ \\/ ___|",
                                "  | ||  __| |  _ \\ / _ \\  | | | \\___ \\",
                                "  | || |  | | |_) | (_) | | |_| |___) |",
                                "  |_||_|  |_|____/ \\___/   \\___/|____/",
                        },
                        requires_color = false,
                },
                fb = {
                        image = "/boot/images/saci-icone.png",
                        width = 80,
                },
        },
}
