-- Native loader calls local.lua after config.load(). Keep failure non-fatal.
local ok, err = pcall(require, "tribo")
if not ok then print("Tribo Boot: " .. tostring(err)) end
