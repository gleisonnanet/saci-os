-- Saci OS brand for the FreeBSD Lua boot loader.
return {
        brand = {
                ascii = {
                        image = {
                                " ____             _    ___  ____",
                                "/ ___|  __ _  ___(_)  / _ \\/ ___|",
                                "\\___ \\ / _` |/ __| | | | | \\___ \\",
                                " ___) | (_| | (__| | | |_| |___) |",
                                "|____/ \\__,_|\\___|_|  \\___/|____/",
                        },
                        requires_color = false,
                },
                fb = {
                        image = "/boot/images/saci-icone.png",
                        width = 80,
                },
        },
}
