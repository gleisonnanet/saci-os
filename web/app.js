const I18N = {
"pt-BR": {
advancedAccount:"Opções avançadas",uidLabel:"UID",primaryGroup:"Grupo principal",extraGroups:"Grupos adicionais",loginClass:"Classe de login",homePath:"Diretório pessoal",homeMode:"Permissões do diretório pessoal (octal)",accountLocked:"Bloquear conta",optionNo:"Não",optionYes:"Sim",
language:"Idioma",languageTitle:"Escolha seu idioma",languageIntro:"Selecione o idioma para continuar a configuração.",languageHelp:"Você poderá alterar essa escolha depois.",languageContinue:"Usar este idioma",navLanguage:"Idioma",navLocation:"Localização",themeDark:"Escuro",themeLight:"Claro",setupAssistant:"Assistente de instalação",navWelcome:"Boas-vindas",navUser:"Conta de usuário",navDisk:"Disco e arquivos",navReview:"Revisão",navInstall:"Instalação",prototypeOnly:"Prévia visual · nenhuma alteração no disco",navLicenses:"Licenças",locationHeading:"Localização e fuso horário",locationIntro:"Escolha uma região no mapa ou selecione o fuso diretamente.",localTimeLabel:"Hora local",mapIllustrative:"Clique no mapa para selecionar a cidade de referência mais próxima.",selectedLocation:"Local selecionado",timezoneHint:"O fuso define o relógio do sistema e pode ser alterado depois.",citySaoPaulo:"São Paulo, Brasil",cityLosAngeles:"Los Angeles, EUA",cityNewYork:"Nova York, EUA",cityLisbon:"Lisboa, Portugal",cityNairobi:"Nairóbi, Quênia",cityTokyo:"Tóquio, Japão",cityUtc:"UTC · referência global",licensesHeading:"Licenças dos componentes",licensesIntro:"Consulte os avisos aplicáveis ao sistema-base e aos programas incluídos.",baseLicenseTitle:"FreeBSD: sistema-base e kernel",baseLicenseBody:"O FreeBSD inclui avisos de copyright e licenças associados aos componentes. Preserve e consulte os avisos distribuídos com cada item.",baseLicenseLink:"Ver licença FreeBSD",packageLicenseTitle:"Pacotes e software adicional",packageLicenseBody:"Cada pacote e dependência pode ter termos próprios. Verifique os metadados e arquivos de licença do componente específico.",packageLicenseLink:"Consultar política de licenças",projectLicenseTitle:"Personalizações do Tribo OS",projectLicenseBody:"A licença dos componentes originais continua valendo. Os avisos e a licença das personalizações do projeto devem ser identificados separadamente.",licenseNote:"Esta tela não substitui nem reúne as licenças em um aceite geral. Consulte a licença de cada componente quando necessário; os avisos correspondentes acompanham o software.",licenseAcknowledge:"Li estas informações e entendo que cada componente mantém seus próprios avisos e condições de licença.",licenseRequired:"Marque a confirmação das informações de licença para continuar.",
welcomeTitle:"Conheça o Tribo OS",welcomeSubtitle:"Vamos preparar seu sistema, passo a passo.",welcomeEdition:"Uma nova experiência, baseada em FreeBSD",welcomeHeadline:"Instalação simples. Você no controle.",welcomeBody:"O assistente vai coletar suas preferências, mostrar exatamente o que será feito e só então iniciar as alterações no disco.",featureOne:"Configuração guiada",featureTwo:"Uma única aplicação das escolhas",featureThree:"Opção de preservar /home",
userHeading:"Crie sua conta",userIntro:"Esses dados serão usados para preparar seu primeiro acesso.",fullName:"Nome completo",userName:"Nome de usuário",computerName:"Nome do computador",password:"Senha",confirmPassword:"Confirme a senha",keyboard:"Teclado",timezone:"Fuso horário",passwordNote:"A senha define o primeiro acesso à conta instalada.",
diskHeading:"Escolha como preparar o disco",diskIntro:"Confira o dispositivo e decida o que deve ser preservado.",driveName:"Disco virtual de teste",driveReady:"Disponível",installMode:"Método de instalação",eraseTitle:"Apagar o disco e instalar",eraseDesc:"Apaga os dados do disco selecionado. Cria o sistema em UFS e /home em ZFS, com compactação LZ4 para as seis bibliotecas S3.",destructive:"Apaga dados",preserveTitle:"Preservar a /home marcada",preserveDesc:"Formata as partições do sistema e mantém os arquivos da partição /home identificada.",keepsHome:"Mantém /home",homeDetected:"Partição /home marcada encontrada",simulated:"SIMULADO",homeSafetyTitle:"A preservação depende de uma /home separada e reconhecida.",homeSafetyBody:"Se /home estiver dentro da mesma partição que o sistema, ela não pode ser mantida enquanto essa partição é formatada. Faça cópia de segurança antes de continuar.",
reviewHeading:"Revise antes de instalar",reviewIntro:"As alterações só começam depois da confirmação final.",reviewUser:"Conta",reviewComputer:"Computador",reviewKeyboard:"Teclado e fuso",reviewTarget:"Disco de destino",reviewPlan:"Plano do disco",finalWarningTitle:"Esta etapa pode apagar dados.",acknowledge:"Entendo que o instalador vai aplicar este plano ao disco selecionado.",noDiskChanges:"Esta é uma prévia visual: nenhum disco será alterado.",
installingTitle:"Preparando o Tribo OS",installingDesc:"O assistente está aplicando o plano confirmado.",taskDisk:"Preparando partições",taskSystem:"Copiando o sistema-base",taskUser:"Configurando sua conta",taskApps:"Configurando o desktop",simulationNotice:"Simulação visual. Nenhum comando de particionamento ou gravação é executado.",completeEyebrow:"PRONTO PARA TESTE",completeTitle:"O Tribo OS está preparado.",completeBody:"Esta prévia concluiu o fluxo visual. Nenhum disco foi modificado; os próximos aplicativos são somente telas de demonstração.",desktopApp:"Desktop",desktopAppDesc:"Prévia do primeiro acesso",fileApp:"Gerenciador de arquivos",fileAppDesc:"Teste de cópia do aplicativo",finishButton:"Concluir prévia",continueButton:"Continuar",backButton:"Voltar",footerNote:"O resumo completo será exibido antes de qualquer instalação.",
stepCounter:"ETAPA {n} DE 8",nameRequired:"Preencha os campos obrigatórios.",passwordMismatch:"As senhas não coincidem.",passwordShort:"Use pelo menos 8 caracteres para a senha.",typeErase:"Digite APAGAR para confirmar",typeInstall:"Digite INSTALAR para confirmar",confirmErase:"APAGAR",confirmInstall:"INSTALAR",erasePlan:"Apagar todas as partições e dados do disco. Esta ação não pode ser desfeita.",preservePlan:"Formatar as partições do sistema e manter somente a partição /home marcada (/dev/vtbd0p3). Outros dados no disco serão apagados.",selectPlanErase:"Apagar disco inteiro",selectPlanPreserve:"Reinstalar o sistema e manter /home marcada",taskDetails:["Tabela de partições pronta","Sistema-base copiado","Conta local preparada","Desktop e File Manager simulados"],progressMessages:["Preparando partições…","Copiando o sistema-base…","Configurando a conta…","Conferindo os aplicativos…"],previewDone:"Prévia concluída"
},
"en-US": {
advancedAccount:"Advanced options",uidLabel:"UID",primaryGroup:"Primary group",extraGroups:"Additional groups",loginClass:"Login class",homePath:"Home directory",homeMode:"Home permissions (octal)",accountLocked:"Lock account",optionNo:"No",optionYes:"Yes",
language:"Language",languageTitle:"Choose your language",languageIntro:"Select a language to continue setup.",languageHelp:"You can change this choice later.",languageContinue:"Use this language",navLanguage:"Language",navLocation:"Location",themeDark:"Dark",themeLight:"Light",setupAssistant:"Installation Assistant",navWelcome:"Welcome",navUser:"User account",navDisk:"Disk and files",navReview:"Review",navInstall:"Install",prototypeOnly:"Visual preview · no disk changes",navLicenses:"Licenses",locationHeading:"Location and time zone",locationIntro:"Choose a region on the map or select the time zone directly.",localTimeLabel:"Local time",mapIllustrative:"Click to choose the nearest reference time zone; pins select cities directly",selectedLocation:"Selected location",timezoneHint:"The time zone sets the system clock and can be changed later.",citySaoPaulo:"São Paulo, Brazil",cityLosAngeles:"Los Angeles, USA",cityNewYork:"New York, USA",cityLisbon:"Lisbon, Portugal",cityNairobi:"Nairobi, Kenya",cityTokyo:"Tokyo, Japan",cityUtc:"UTC · global reference",licensesHeading:"Component licenses",licensesIntro:"Review the notices that apply to the base system and included programs.",baseLicenseTitle:"FreeBSD: base system and kernel",baseLicenseBody:"FreeBSD includes copyright and license notices associated with its components. Preserve and consult the notices distributed with each item.",baseLicenseLink:"View the FreeBSD license",packageLicenseTitle:"Packages and additional software",packageLicenseBody:"Each package and dependency may have its own terms. Check the metadata and license files for the specific component.",packageLicenseLink:"Read the licensing policy",projectLicenseTitle:"Tribo OS customizations",projectLicenseBody:"The original components keep their own licenses. Notices and licensing for project customizations must be identified separately.",licenseNote:"This screen does not replace or combine licenses into a blanket acceptance. Consult each component license when needed; the relevant notices accompany the software.",licenseAcknowledge:"I have read this information and understand each component retains its own license notices and terms.",licenseRequired:"Confirm the license information to continue.",
welcomeTitle:"Meet Tribo OS",welcomeSubtitle:"Let's prepare your system, one step at a time.",welcomeEdition:"A new experience, based on FreeBSD",welcomeHeadline:"A simple install. You stay in control.",welcomeBody:"The assistant collects your choices, shows exactly what will happen, and only then begins applying changes to the disk.",featureOne:"Guided setup",featureTwo:"Apply choices in one pass",featureThree:"Option to preserve /home",
userHeading:"Create your account",userIntro:"These details prepare your first login.",fullName:"Full name",userName:"User name",computerName:"Computer name",password:"Password",confirmPassword:"Confirm password",keyboard:"Keyboard",timezone:"Time zone",passwordNote:"The password sets the login for the installed account.",
diskHeading:"Choose how to prepare the disk",diskIntro:"Review the device and choose what to preserve.",driveName:"Test virtual disk",driveReady:"Available",installMode:"Installation method",eraseTitle:"Erase disk and install",eraseDesc:"Erases the selected disk. Creates a UFS system and a ZFS /home, with LZ4 compression for the six S3 libraries.",destructive:"Erases data",preserveTitle:"Preserve the flagged /home",preserveDesc:"Formats system partitions and keeps files from the detected /home partition.",keepsHome:"Keeps /home",homeDetected:"Flagged /home partition found",simulated:"SIMULATED",homeSafetyTitle:"Preservation requires a separate, recognized /home partition.",homeSafetyBody:"If /home is inside the same partition as the system, it cannot be kept while that partition is formatted. Back up your files before continuing.",
reviewHeading:"Review before installing",reviewIntro:"No changes start until the final confirmation.",reviewUser:"Account",reviewComputer:"Computer",reviewKeyboard:"Keyboard and time zone",reviewTarget:"Target disk",reviewPlan:"Disk plan",finalWarningTitle:"This step can erase data.",acknowledge:"I understand the installer will apply this plan to the selected disk.",noDiskChanges:"This is a visual preview: no disk will be changed.",
installingTitle:"Preparing Tribo OS",installingDesc:"The assistant is applying the confirmed plan.",taskDisk:"Preparing partitions",taskSystem:"Copying the base system",taskUser:"Setting up your account",taskApps:"Configuring the desktop",simulationNotice:"Visual simulation. No partitioning or disk-writing command is run.",completeEyebrow:"READY TO TEST",completeTitle:"Tribo OS is prepared.",completeBody:"This preview completed the visual flow. No disk was modified; the next apps are demonstration screens only.",desktopApp:"Desktop",desktopAppDesc:"First-login preview",fileApp:"File Manager",fileAppDesc:"App copy check",finishButton:"Finish preview",continueButton:"Continue",backButton:"Back",footerNote:"A full summary appears before any installation.",
stepCounter:"STEP {n} OF 8",nameRequired:"Complete the required fields.",passwordMismatch:"The passwords do not match.",passwordShort:"Use at least 8 characters for the password.",typeErase:"Type ERASE to confirm",typeInstall:"Type INSTALL to confirm",confirmErase:"ERASE",confirmInstall:"INSTALL",erasePlan:"Erase all partitions and data on this disk. This cannot be undone.",preservePlan:"Format system partitions and keep only the flagged /home partition (/dev/vtbd0p3). Other data on the disk will be erased.",selectPlanErase:"Erase entire disk",selectPlanPreserve:"Reinstall system and keep flagged /home",taskDetails:["Partition table prepared","Base system copied","Local account prepared","Desktop and File Manager simulated"],progressMessages:["Preparing partitions…","Copying the base system…","Setting up the account…","Checking applications…"],previewDone:"Preview complete"
},
"es-ES": {
advancedAccount:"Opciones avanzadas",uidLabel:"UID",primaryGroup:"Grupo principal",extraGroups:"Grupos adicionales",loginClass:"Clase de inicio",homePath:"Directorio personal",homeMode:"Permisos de /home (octal)",accountLocked:"Bloquear cuenta",optionNo:"No",optionYes:"Sí",
language:"Idioma",languageTitle:"Elige tu idioma",languageIntro:"Selecciona el idioma para continuar la configuración.",languageHelp:"Podrás cambiar esta opción más adelante.",languageContinue:"Usar este idioma",navLanguage:"Idioma",navLocation:"Ubicación",themeDark:"Oscuro",themeLight:"Claro",setupAssistant:"Asistente de instalación",navWelcome:"Bienvenida",navUser:"Cuenta de usuario",navDisk:"Disco y archivos",navReview:"Revisión",navInstall:"Instalación",prototypeOnly:"Vista previa · el disco no se modifica",navLicenses:"Licencias",locationHeading:"Ubicación y zona horaria",locationIntro:"Elige una región en el mapa o selecciona la zona horaria directamente.",localTimeLabel:"Hora local",mapIllustrative:"Haz clic para elegir la zona de referencia más cercana; los marcadores seleccionan ciudades",selectedLocation:"Ubicación seleccionada",timezoneHint:"La zona horaria configura el reloj del sistema y se puede cambiar después.",citySaoPaulo:"São Paulo, Brasil",cityLosAngeles:"Los Ángeles, EE. UU.",cityNewYork:"Nueva York, EE. UU.",cityLisbon:"Lisboa, Portugal",cityNairobi:"Nairobi, Kenia",cityTokyo:"Tokio, Japón",cityUtc:"UTC · referencia global",licensesHeading:"Licencias de los componentes",licensesIntro:"Consulta los avisos aplicables al sistema base y a los programas incluidos.",baseLicenseTitle:"FreeBSD: sistema base y kernel",baseLicenseBody:"FreeBSD incluye avisos de copyright y licencias asociados a sus componentes. Conserva y consulta los avisos distribuidos con cada elemento.",baseLicenseLink:"Ver la licencia de FreeBSD",packageLicenseTitle:"Paquetes y software adicional",packageLicenseBody:"Cada paquete y dependencia puede tener sus propios términos. Revisa los metadatos y archivos de licencia del componente específico.",packageLicenseLink:"Consultar la política de licencias",projectLicenseTitle:"Personalizaciones de Tribo OS",projectLicenseBody:"Los componentes originales mantienen sus licencias. Los avisos y la licencia de las personalizaciones del proyecto deben identificarse por separado.",licenseNote:"Esta pantalla no sustituye ni combina las licencias en una aceptación general. Consulta la licencia de cada componente cuando sea necesario; los avisos correspondientes acompañan al software.",licenseAcknowledge:"He leído esta información y entiendo que cada componente conserva sus propios avisos y condiciones de licencia.",licenseRequired:"Confirma la información de licencias para continuar.",
welcomeTitle:"Conoce Tribo OS",welcomeSubtitle:"Preparemos tu sistema paso a paso.",welcomeEdition:"Una nueva experiencia basada en FreeBSD",welcomeHeadline:"Instalación sencilla. Tú tienes el control.",welcomeBody:"El asistente recopila tus preferencias, muestra qué hará y solo entonces aplica los cambios al disco.",featureOne:"Configuración guiada",featureTwo:"Aplicación en un solo paso",featureThree:"Opción para conservar /home",
userHeading:"Crea tu cuenta",userIntro:"Estos datos preparan tu primer acceso.",fullName:"Nombre completo",userName:"Nombre de usuario",computerName:"Nombre del equipo",password:"Contraseña",confirmPassword:"Confirma la contraseña",keyboard:"Teclado",timezone:"Zona horaria",passwordNote:"La contraseña define el acceso a la cuenta instalada.",
diskHeading:"Elige cómo preparar el disco",diskIntro:"Revisa el dispositivo y decide qué conservar.",driveName:"Disco virtual de prueba",driveReady:"Disponible",installMode:"Método de instalación",eraseTitle:"Borrar el disco e instalar",eraseDesc:"Borra el disco seleccionado. Crea el sistema en UFS y /home en ZFS, con compresión LZ4 para las seis bibliotecas S3.",destructive:"Borra datos",preserveTitle:"Conservar la /home marcada",preserveDesc:"Formatea las particiones del sistema y conserva los archivos de la partición /home detectada.",keepsHome:"Conserva /home",homeDetected:"Se encontró una partición /home marcada",simulated:"SIMULADO",homeSafetyTitle:"La conservación requiere una partición /home separada y reconocida.",homeSafetyBody:"Si /home está dentro de la misma partición que el sistema, no se puede conservar al formatearla. Haz una copia de seguridad antes de continuar.",
reviewHeading:"Revisa antes de instalar",reviewIntro:"Los cambios solo comienzan tras la confirmación final.",reviewUser:"Cuenta",reviewComputer:"Equipo",reviewKeyboard:"Teclado y zona horaria",reviewTarget:"Disco de destino",reviewPlan:"Plan del disco",finalWarningTitle:"Este paso puede borrar datos.",acknowledge:"Entiendo que el instalador aplicará este plan al disco seleccionado.",noDiskChanges:"Esta es una vista previa: no se modificará ningún disco.",
installingTitle:"Preparando Tribo OS",installingDesc:"El asistente aplica el plan confirmado.",taskDisk:"Preparando particiones",taskSystem:"Copiando el sistema base",taskUser:"Configurando tu cuenta",taskApps:"Configurando el escritorio",simulationNotice:"Simulación visual. No se ejecuta ningún comando de particionado o escritura.",completeEyebrow:"LISTO PARA PROBAR",completeTitle:"Tribo OS está preparado.",completeBody:"La vista previa completó el flujo visual. No se modificó ningún disco; las siguientes aplicaciones son solo demostraciones.",desktopApp:"Escritorio",desktopAppDesc:"Vista del primer inicio",fileApp:"Gestor de archivos",fileAppDesc:"Prueba de copia de la aplicación",finishButton:"Terminar vista previa",continueButton:"Continuar",backButton:"Volver",footerNote:"Se mostrará un resumen completo antes de instalar.",
stepCounter:"PASO {n} DE 8",nameRequired:"Completa los campos obligatorios.",passwordMismatch:"Las contraseñas no coinciden.",passwordShort:"Usa al menos 8 caracteres.",typeErase:"Escribe BORRAR para confirmar",typeInstall:"Escribe INSTALAR para confirmar",confirmErase:"BORRAR",confirmInstall:"INSTALAR",erasePlan:"Borrar todas las particiones y los datos del disco. Esta acción no se puede deshacer.",preservePlan:"Formatear las particiones del sistema y conservar solo la /home marcada (/dev/vtbd0p3). Se borrarán los demás datos.",selectPlanErase:"Borrar todo el disco",selectPlanPreserve:"Reinstalar y conservar la /home marcada",taskDetails:["Tabla de particiones preparada","Sistema base copiado","Cuenta local preparada","Escritorio y gestor de archivos simulados"],progressMessages:["Preparando particiones…","Copiando el sistema base…","Configurando la cuenta…","Verificando aplicaciones…"],previewDone:"Vista previa completada"
}
};
for (const [language, values] of Object.entries({"pt-BR": {"preserveScope": "O que deseja manter?", "preserveAllTitle": "Workspace e System", "preserveAllDesc": "Mantém seus arquivos pessoais e as configurações existentes.", "preserveWorkspaceTitle": "Somente Workspace", "preserveWorkspaceDesc": "Mantém os arquivos pessoais e recria a pasta system da conta selecionada.", "resetsSystem": "Limpa System", "selectPlanWorkspace": "Manter Workspace e limpar System", "workspacePlan": "A partição do sistema será formatada. O Workspace da conta selecionada e os demais dados de /home serão preservados; arquivos técnicos e configurações de system dessa conta serão apagados.", "typeResetSystem": "Digite LIMPAR para confirmar", "confirmResetSystem": "LIMPAR", "preserveTitle": "Manter a home", "preserveDesc": "Reinstala o sistema e permite escolher o que preservar dentro de /home.", "selectPlanPreserve": "Manter Workspace e System", "preservePlan": "A partição do sistema será formatada. A home separada, incluindo Workspace e System, será mantida. Faça backup antes de continuar."}, "en-US": {"preserveScope": "What should be kept?", "preserveAllTitle": "Workspace and System", "preserveAllDesc": "Keep your personal files and existing settings.", "preserveWorkspaceTitle": "Workspace only", "preserveWorkspaceDesc": "Keep personal files and recreate the selected account’s system folder.", "resetsSystem": "Reset System", "selectPlanWorkspace": "Keep Workspace and reset System", "workspacePlan": "The system partition will be formatted. The selected account’s Workspace and other /home data will be kept; its technical system files and settings will be deleted.", "typeResetSystem": "Type RESET to confirm", "confirmResetSystem": "RESET", "preserveTitle": "Keep home", "preserveDesc": "Reinstall the system and choose what to preserve inside /home.", "selectPlanPreserve": "Keep Workspace and System", "preservePlan": "The system partition will be formatted. The separate home, including Workspace and System, will be kept. Back up before continuing."}, "es-ES": {"preserveScope": "¿Qué deseas conservar?", "preserveAllTitle": "Workspace y System", "preserveAllDesc": "Conserva tus archivos personales y la configuración existente.", "preserveWorkspaceTitle": "Solo Workspace", "preserveWorkspaceDesc": "Conserva tus archivos personales y vuelve a crear system de la cuenta seleccionada.", "resetsSystem": "Limpiar System", "selectPlanWorkspace": "Conservar Workspace y limpiar System", "workspacePlan": "Se formateará la partición del sistema. Se conservarán Workspace y los demás datos de /home; se borrarán los archivos técnicos y la configuración de system de la cuenta seleccionada.", "typeResetSystem": "Escribe LIMPIAR para confirmar", "confirmResetSystem": "LIMPIAR", "preserveTitle": "Conservar home", "preserveDesc": "Reinstala el sistema y permite elegir qué conservar dentro de /home.", "selectPlanPreserve": "Conservar Workspace y System", "preservePlan": "Se formateará la partición del sistema. Se conservará home, incluyendo Workspace y System. Haz una copia de seguridad antes de continuar."}})) Object.assign(I18N[language], values);
Object.assign(I18N['pt-BR'], {preserveTitle:"Manter arquivos do usuário",preserveDesc:"Reinstala o sistema preservando o Workspace e seus arquivos pessoais.",keepSystemTitle:"Manter configurações do sistema (System)",systemToggleDescription:"Desligue para recriar as configurações sem apagar os arquivos pessoais."});
Object.assign(I18N['en-US'], {preserveTitle:"Keep user files",preserveDesc:"Reinstall while preserving your Workspace and personal files.",keepSystemTitle:"Keep system settings (System)",systemToggleDescription:"Turn off to recreate settings without deleting personal files."});
Object.assign(I18N['es-ES'], {preserveTitle:"Conservar archivos del usuario",preserveDesc:"Reinstala el sistema conservando Workspace y tus archivos personales.",keepSystemTitle:"Conservar configuración del sistema (System)",systemToggleDescription:"Desactiva para recrear la configuración sin borrar archivos personales."});
Object.assign(I18N['pt-BR'], {scanAccess:'Ler acesso pelo celular', rotate:'↻ Girar tela', remote:'Permitir instalação remota', emptyDisk:'Nenhum disco interno disponível', chooseDisk:'Selecione o disco', passwordLabel:'Senha', certLabel:'Confira a impressão digital do certificado'});
Object.assign(I18N['en-US'], {scanAccess:'Scan access details with your phone', rotate:'↻ Rotate screen', remote:'Allow remote installation', emptyDisk:'No available internal disk', chooseDisk:'Select a disk', passwordLabel:'Password', certLabel:'Verify the certificate fingerprint'});
Object.assign(I18N['es-ES'], {scanAccess:'Leer los datos de acceso con el móvil', rotate:'↻ Girar pantalla', remote:'Permitir instalación remota', emptyDisk:'Ningún disco interno disponible', chooseDisk:'Selecciona un disco', passwordLabel:'Contraseña', certLabel:'Comprueba la huella del certificado'});
I18N['pt-BR'].diskIntro='O Tribo ocupa um disco inteiro e não oferece dual boot. Apagar remove o sistema anterior e todas as partições do disco selecionado.';
I18N['en-US'].diskIntro='Tribo requires a dedicated disk. Dual boot is unsupported. Erasing removes the previous OS and all partitions on the selected disk.';
I18N['es-ES'].diskIntro='Tribo requiere un disco dedicado y no admite arranque dual. Borrar elimina el sistema anterior y todas las particiones del disco seleccionado.';
const localeSelect = document.getElementById("language");
const themeToggle = document.getElementById("themeToggle");
let theme = localStorage.getItem("saciTheme") || "dark";
let locale = localStorage.getItem("saciLocale") || "pt-BR";
if (!I18N[locale]) locale = "pt-BR";
let liveInstall = false;
let step = 0;
let diskMode = "erase";
let progressTimer;
const t = key => I18N[locale][key] || I18N["pt-BR"][key] || key;

function applyTheme() {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
  themeToggle.querySelector(".theme-icon").textContent = theme === "dark" ? "☼" : "☾";
  document.getElementById("themeLabel").textContent = t(theme === "dark" ? "themeLight" : "themeDark");
}

function applyLanguage() {
  document.documentElement.lang = locale;
  localeSelect.value = locale;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    if (!el.dataset.defaultText) el.dataset.defaultText = el.textContent;
    el.textContent = locale === "pt-BR" ? el.dataset.defaultText : t(el.dataset.i18n);
  });
  refreshTimezoneCatalog();
  document.querySelectorAll(".language-option").forEach(button => {
    const selected = button.dataset.locale === locale;
    button.classList.toggle("selected",selected);
    button.setAttribute("aria-pressed",String(selected));
  });
  applyTheme();
  document.getElementById("step-counter").textContent = t("stepCounter").replace("{n}", Math.min(step + 1,8));
  const titles = ["languageTitle","welcomeTitle","locationHeading","userHeading","diskHeading","licensesHeading","reviewHeading","installingTitle","completeTitle"];
  const descriptions = ["languageIntro","welcomeSubtitle","locationIntro","userIntro","diskIntro","licensesIntro","reviewIntro","installingDesc","completeBody"];
  document.getElementById("window-title").textContent = t(titles[step]);
  document.getElementById("step-description").textContent = t(descriptions[step]);
  document.querySelector(".workspace-header").hidden = step === 8;
  updateReview();
  updateLocalTime();
  updateDiskMode(false);
  updateButtons();
}
function setStep(next) {
  step = Math.max(0, Math.min(8,next));
  document.querySelectorAll(".step-panel").forEach(el => {
    const active = Number(el.dataset.panel) === step;
    el.hidden = !active;
    el.classList.toggle("visible",active);
  });
  document.querySelectorAll(".step-nav").forEach(el => {
    const n = Number(el.dataset.stepNav);
    el.classList.toggle("active",n === step || (step === 8 && n === 7));
    el.classList.toggle("complete",n < step);
  });
  document.getElementById("step-counter").textContent = t("stepCounter").replace("{n}", Math.min(step + 1,8));
  const titles = ["languageTitle","welcomeTitle","locationHeading","userHeading","diskHeading","licensesHeading","reviewHeading","installingTitle","completeTitle"];
  const descs = ["languageIntro","welcomeSubtitle","locationIntro","userIntro","diskIntro","licensesIntro","reviewIntro","installingDesc","completeBody"];
  document.getElementById("window-title").textContent = t(titles[step]);
  document.getElementById("step-description").textContent = t(descs[step]);
  document.querySelector(".workspace-header").hidden = step === 8;
  updateButtons();
  if (step === 6) updateReview();
  if (step === 7 && !liveInstall) runSimulation();
}
function updateButtons() {
  const back = document.getElementById("backButton");
  const next = document.getElementById("nextButton");
  back.hidden = step === 8;
  back.disabled = step === 0 || step >= 7;
  next.hidden = step >= 7;
  if (step === 0) next.querySelector("span").textContent = t("languageContinue");
  else if (step === 4) next.querySelector("span").textContent = t("navLicenses");
  else if (step === 5) next.querySelector("span").textContent = t("navReview");
  else if (step === 6) next.querySelector("span").textContent = locale === "en-US" ? "Install now" : (locale === "es-ES" ? "Instalar ahora" : "Instalar agora");
  else next.querySelector("span").textContent = t("continueButton");
  next.disabled = (step === 4 && liveInstall && !document.getElementById("targetDisk").value) || (step === 5 && !document.getElementById("licenseAcknowledge").checked) || (step === 6 && (!document.getElementById("acknowledge").checked ||
    document.getElementById("confirmationText").value.trim().toLocaleUpperCase() !== requiredToken()));
  next.classList.toggle("destructive-action",step === 6 && diskMode !== "preserve");
  next.querySelector("b").textContent = "›";
}
function requiredToken() { return t(diskMode === "erase" ? "confirmErase" : diskMode === "preserve_workspace" ? "confirmResetSystem" : "confirmInstall"); }
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => el.classList.remove("show"),2600);
}
function validateUser() {
  const extra = document.getElementById('extraGroups');
  extra.value = [...new Set(['wheel', ...extra.value.split(/[ ,]+/).filter(Boolean)])].join(', ');
  if (document.getElementById('userName').value.trim() === 'visitante' ||
      document.getElementById('primaryGroup').value.trim() === 'wheel') {
    showToast({'pt-BR':'Use uma conta pessoal e deixe wheel nos grupos adicionais.', 'en-US':'Use a personal account and keep wheel in additional groups.', 'es-ES':'Usa una cuenta personal y mantén wheel en los grupos adicionales.'}[locale]);
    return false;
  }
  const fields = ["fullName","userName","computerName","password","passwordConfirm"].map(id => document.getElementById(id));
  for (const f of fields) if (!f.value.trim() || !f.checkValidity()) { f.focus(); f.reportValidity(); showToast(t("nameRequired")); return false; }
  if (fields[3].value.length < 8) { fields[3].focus(); showToast(t("passwordShort")); return false; }
  if (fields[3].value !== fields[4].value) { fields[4].focus(); showToast(t("passwordMismatch")); return false; }
  for (const field of document.querySelectorAll('.advanced-account input')) { if (!field.checkValidity()) { field.closest('details').open = true; field.reportValidity(); return false; } }
  return true;
}
function updateDiskMode(clearText) {
  const checked = document.querySelector('input[name="diskMode"]:checked');
  const primary = checked ? checked.value : "erase";
  diskMode = primary === "preserve" ? (document.getElementById("keepSystem").checked ? "preserve" : "preserve_workspace") : "erase";
  document.getElementById("preserveDetails").hidden = primary !== "preserve";
  const pBox = document.getElementById("partitionSliderBox");
  if (pBox) pBox.hidden = !(diskMode === "erase" && pBox.dataset.ready === "1");
  document.getElementById("eraseChoice").classList.toggle("selected",diskMode === "erase");
  document.getElementById("preserveChoice").classList.toggle("selected",primary === "preserve");
  document.getElementById("confirmationLabel").textContent = t(diskMode === "erase" ? "typeErase" : diskMode === "preserve_workspace" ? "typeResetSystem" : "typeInstall");
  if (clearText !== false) document.getElementById("confirmationText").value = "";
  updateReview();
  updateButtons();
}
function updateReview() {
  const admin = document.getElementById('primaryGroup').value.trim() !== 'wheel' && document.getElementById('accountLocked').value === 'no'
    && document.getElementById('loginShell').value !== '/usr/sbin/nologin'
    && document.getElementById('userName').value.trim() !== 'visitante';
  const access = {
    'pt-BR': ['Administrador · wheel · doas com senha · acesso por SSH e HTTPS', 'Sem acesso remoto. Confira os grupos adicionais, o shell e o bloqueio da conta.'],
    'en-US': ['Administrator · wheel · doas with password · SSH and HTTPS access', 'No remote access. Check additional groups, login shell and account lock.'],
    'es-ES': ['Administrador · wheel · doas con contraseña · acceso por SSH y HTTPS', 'Sin acceso remoto. Revisa los grupos adicionales, el shell y el bloqueo de la cuenta.']
  }[locale][admin ? 0 : 1];
  document.getElementById('accessSummary').textContent = access;
  document.getElementById('reviewAccess').textContent = access;
  document.getElementById('reviewProfile').textContent = [
    'accountUid','primaryGroup','extraGroups','homePath','homeMode','loginShell','loginClass'
  ].map(id => (id === 'accountUid' ? 'UID ' : '') + document.getElementById(id).value).join(' · ');
  const full = document.getElementById("fullName").value.trim() || "—";
  const user = document.getElementById("userName").value.trim();
  document.getElementById("reviewUserValue").textContent = user ? full + " (" + user + ")" : full;
  document.getElementById("reviewComputerValue").textContent = document.getElementById("computerName").value.trim() || "—";
  const kb = document.getElementById("keyboard"), tz = document.getElementById("timezone"), location = document.getElementById("locationSelect");
  document.getElementById("reviewLocaleValue").textContent = kb.options[kb.selectedIndex].text + " · " + location.options[location.selectedIndex].text + " · " + tz.value;
  document.getElementById("reviewDiskValue").textContent = t(diskMode === "erase" ? "selectPlanErase" : diskMode === "preserve_workspace" ? "selectPlanWorkspace" : "selectPlanPreserve");
  document.getElementById("finalWarningBody").textContent = t(diskMode === "erase" ? "erasePlan" : diskMode === "preserve_workspace" ? "workspacePlan" : "preservePlan");
  document.getElementById("reviewDiskValue").classList.toggle("warning-text",diskMode !== "preserve");
  document.getElementById("reviewDiskValue").classList.toggle("keep-text",diskMode === "preserve");
}
function runSimulation() {
  clearInterval(progressTimer);
  const bar = document.getElementById("progressBar");
  const percent = document.getElementById("progressPercent");
  const message = document.getElementById("progressMessage");
  const tasks = Array.from(document.querySelectorAll("[data-task]"));
  let tick = 0;
  tasks.forEach((el,i) => { el.classList.remove("active","done"); el.querySelector(".task-status").textContent = "○"; document.getElementById("taskDetail" + i).textContent = ""; });
  bar.style.width = "0%"; percent.textContent = "0%"; message.textContent = t("progressMessages")[0];
  progressTimer = setInterval(() => {
    tick++;
    const index = Math.min(Math.floor((tick - 1) / 4),3);
    const pct = Math.min(tick * 6.25,100);
    bar.style.width = pct + "%"; percent.textContent = Math.round(pct) + "%"; message.textContent = t("progressMessages")[index];
    tasks.forEach((el,i) => {
      el.classList.toggle("done",i < index); el.classList.toggle("active",i === index);
      el.querySelector(".task-status").textContent = i < index ? "✓" : (i === index ? "◌" : "○");
      if (i < index) document.getElementById("taskDetail" + i).textContent = t("taskDetails")[i];
    });
    if (pct >= 100) {
      clearInterval(progressTimer);
      tasks.forEach((el,i) => { el.classList.remove("active"); el.classList.add("done"); el.querySelector(".task-status").textContent = "✓"; document.getElementById("taskDetail" + i).textContent = t("taskDetails")[i]; });
      message.textContent = t("previewDone");
      setTimeout(() => setStep(8),650);
    }
  },125);
}

localeSelect.addEventListener("change",() => {
  locale = localeSelect.value;
  localStorage.setItem("saciLocale",locale);
  applyLanguage();
});
themeToggle.addEventListener("click",() => {
  theme = theme === "light" ? "dark" : "light";
  localStorage.setItem("saciTheme",theme);
  applyTheme();
});
document.querySelectorAll(".language-option").forEach(button => button.addEventListener("click",() => {
  locale = button.dataset.locale;
  localStorage.setItem("saciLocale",locale);
  applyLanguage();
}));
document.getElementById("backButton").addEventListener("click",() => setStep(step - 1));
document.getElementById("nextButton").addEventListener("click",async () => {
  if (step === 3 && !validateUser()) return;
  if (step === 3 && location.port === '8000') {
    const val = id => document.getElementById(id).value.trim();
    const payload = {username:val('userName'),full_name:val('fullName'),hostname:val('computerName'),uid:val('accountUid') ? Number(val('accountUid')) : null,primary_group:val('primaryGroup'),extra_groups:val('extraGroups'),login_class:val('loginClass'),shell:val('loginShell'),home:val('homePath'),mode:val('homeMode'),locked:val('accountLocked') === 'yes'};
    try { const result = await fetch('/api/validate/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); if (!result.ok) { showToast('Invalid account configuration'); return; } } catch (_) { showToast('API unavailable'); return; }
  }
  if (step === 5 && !document.getElementById("licenseAcknowledge").checked) {
    showToast(t("licenseRequired")); return;
  }
  if (step === 6) {
    if (!document.getElementById("acknowledge").checked || document.getElementById("confirmationText").value.trim().toLocaleUpperCase() !== requiredToken()) {
      showToast(t("noDiskChanges")); return;
    }
    setStep(7);
  } else setStep(step + 1);
});
document.querySelectorAll('input[name="diskMode"],#keepSystem').forEach(el => el.addEventListener("change",() => updateDiskMode(true)));
document.getElementById("acknowledge").addEventListener("change",updateButtons);
document.getElementById("licenseAcknowledge").addEventListener("change",updateButtons);
document.getElementById("confirmationText").addEventListener("input",updateButtons);
["fullName","userName","computerName","keyboard","extraGroups","loginShell","accountLocked"].forEach(id => document.getElementById(id).addEventListener("input",updateReview));
const timezoneRows=window.TRIBO_TIMEZONES||[];
const timezoneById=new Map(timezoneRows.map(row=>[row[1],row]));
const countrySelect=document.getElementById('countrySelect'), locationSelect=document.getElementById('locationSelect'), timezoneSelect=document.getElementById('timezone');
const worldMap=document.querySelector('.world-map'), marker=document.getElementById('timezone-marker'), points=document.getElementById('timezone-points');
const localizedCountries={'pt-BR':'País / região','en-US':'Country / region','es-ES':'País / región'};
function countryName(code){
 if(!code)return 'UTC';
 try{return new Intl.DisplayNames([locale],{type:'region'}).of(code)||code;}catch{return code;}
}
function cityName(row){
 const aliases={'America/Sao_Paulo':'São Paulo','America/Belem':'Belém','America/Maceio':'Maceió','America/Cuiaba':'Cuiabá','America/Santarem':'Santarém','America/Araguaina':'Araguaína','America/Eirunepe':'Eirunepé'};
 return aliases[row[1]]||row[1].split('/').at(-1).replace(/_/g,' ');
}
function option(value,label){const el=document.createElement('option');el.value=value;el.textContent=label;return el;}
function updateCities(code,zone){
 const rows=timezoneRows.filter(row=>row[0]===code).sort((a,b)=>cityName(a).localeCompare(cityName(b),locale));
 locationSelect.replaceChildren(...rows.map(row=>option(row[1],cityName(row)+', '+countryName(row[0]))));
 locationSelect.value=zone&&rows.some(row=>row[1]===zone)?zone:rows[0]?.[1]||'UTC';
 return locationSelect.value;
}
function refreshTimezoneCatalog(){
 const zone=timezoneSelect.value||'America/Sao_Paulo', row=timezoneById.get(zone)||timezoneById.get('UTC');
 const countries=[...new Set(timezoneRows.map(row=>row[0]))].sort((a,b)=>countryName(a).localeCompare(countryName(b),locale));
 countrySelect.replaceChildren(...countries.map(code=>option(code,countryName(code))));
 document.getElementById('countryLabel').textContent=localizedCountries[locale]||localizedCountries['pt-BR'];
 const groups=new Map();
 for(const entry of [...timezoneRows].sort((a,b)=>a[1].localeCompare(b[1]))){
  const region=entry[1].includes('/')?entry[1].split('/')[0]:'UTC';
  if(!groups.has(region)){const group=document.createElement('optgroup');group.label=region;groups.set(region,group);}
  groups.get(region).append(option(entry[1],entry[1]));
 }
 timezoneSelect.replaceChildren(...groups.values());
 if(row){countrySelect.value=row[0];updateCities(row[0],zone);timezoneSelect.value=zone;paintMap(zone);}
}
function updateLocalTime(){
 const zone=timezoneSelect.value||'UTC';
 try{document.getElementById('localTime').textContent=new Intl.DateTimeFormat(locale,{timeZone:zone,hour:'2-digit',minute:'2-digit',timeZoneName:'short'}).format(new Date());}
 catch{document.getElementById('localTime').textContent=zone;}
}
function mapRect(){
 const rect=worldMap.getBoundingClientRect(),scale=Math.min(rect.width/900,rect.height/360);
 return {rect,width:900*scale,height:360*scale,x:(rect.width-900*scale)/2,y:(rect.height-360*scale)/2};
}
function paintMap(zone){
 const m=mapRect();if(!m.width||!m.height)return;
 const project=row=>[m.x+(row[3]+180)/360*m.width,m.y+(85-row[2])/145*m.height];
 points.replaceChildren();
 for(const row of timezoneRows){if(row[2]===null||row[2]<-60||row[2]>85)continue;const dot=document.createElement('span');const [x,y]=project(row);dot.className='timezone-point';dot.style.left=x+'px';dot.style.top=y+'px';points.append(dot);}
 const row=timezoneById.get(zone);marker.hidden=!row||row[2]===null||row[2]<-60;
 if(!marker.hidden){const [x,y]=project(row);marker.style.left=x+'px';marker.style.top=y+'px';marker.title=cityName(row)+', '+countryName(row[0]);marker.setAttribute('aria-label',marker.title);}
}
function syncLocation(zone){
 const row=timezoneById.get(zone);if(!row)return;
 timezoneSelect.value=zone;countrySelect.value=row[0];updateCities(row[0],zone);
 paintMap(zone);updateLocalTime();updateReview();
}
countrySelect.addEventListener('change',()=>syncLocation(updateCities(countrySelect.value)));
locationSelect.addEventListener('change',event=>syncLocation(event.target.value));
timezoneSelect.addEventListener('change',event=>syncLocation(event.target.value));
new ResizeObserver(()=>paintMap(timezoneSelect.value)).observe(worldMap);
worldMap.addEventListener('click',event=>{
 if(event.target.closest('.map-pin'))return;
 const m=mapRect(),x=event.clientX-m.rect.left-m.x,y=event.clientY-m.rect.top-m.y;
 if(x<0||y<0||x>m.width||y>m.height)return;
 const lon=x/m.width*360-180,lat=85-y/m.height*145,rad=d=>d*Math.PI/180;
 let nearest=null,distance=Infinity;
 for(const row of timezoneRows){
  if(row[2]===null)continue;
  const a=Math.sin(rad(row[2]-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(row[2]))*Math.sin(rad(row[3]-lon)/2)**2;
  const d=2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
  if(d<distance){nearest=row;distance=d;}
 }
 if(nearest)syncLocation(nearest[1]);
});
setInterval(updateLocalTime,60000);
// A sugestão acompanha o primeiro nome enquanto o usuário não escolhe outro login.
function suggestUsername(fullName) {
  const first = String(fullName || '').trim().split(/\s+/)[0] || '';
  return first.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9_-]/g,'').replace(/^[^a-z_]+/,'').slice(0,32);
}
let usernameEdited = false;
const fullNameInput = document.getElementById("fullName");
const usernameInput = document.getElementById("userName");
const automaticFields = {primaryGroup: '', homePath: '/home/'};
const manualFields = new Set();
function syncAccountPaths() {
  const login = usernameInput.value.trim();
  for (const [id, prefix] of Object.entries(automaticFields)) {
    if (!manualFields.has(id)) document.getElementById(id).value = login ? prefix + login : '';
  }
  const compEl = document.getElementById('computerName');
  if (compEl && !manualFields.has('computerName')) {
    const clean = login.toLowerCase().replace(/[^a-z0-9-]/g, '');
    compEl.value = clean ? `${clean}-pc` : '';
  }
  updateReview();
}
document.getElementById('computerName')?.addEventListener('input', (e) => {
  const clean = usernameInput.value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const autoVal = clean ? `${clean}-pc` : '';
  if (e.target.value.trim() && e.target.value.trim() !== autoVal) manualFields.add('computerName');
  else manualFields.delete('computerName');
});
for (const [id, prefix] of Object.entries(automaticFields)) {
  const input = document.getElementById(id);
  input.addEventListener('input', () => {
    if (input.value && input.value !== prefix + usernameInput.value.trim()) manualFields.add(id);
    else manualFields.delete(id);
  });
  input.addEventListener('blur', syncAccountPaths);
}
usernameInput.addEventListener('input', syncAccountPaths);
usernameInput.addEventListener("input",() => {
  usernameEdited = Boolean(usernameInput.value.trim()) && usernameInput.value !== suggestUsername(fullNameInput.value);
});
fullNameInput.addEventListener("input",() => {
  if (!usernameEdited) usernameInput.value = suggestUsername(fullNameInput.value);
  syncAccountPaths();
});
applyLanguage();
syncLocation(document.getElementById("timezone").value);
setStep(0);

// A static preview runs independently; on the ISO FastAPI controls the wizard.
(async function connectSetup() {
  let first;
  try {
    const response = await fetch('/api/setup');
    if (!response.ok) return;
    first = await response.json();
    if (!Number.isInteger(first.index)) return;
  } catch { return; }
  liveInstall = true;
  if (first.default_uid) document.getElementById('accountUid').value = first.default_uid;
  const select = document.getElementById('targetDisk');
  let disks = [];
  try {
    const response = await fetch('/api/setup/disk/options');
    if (!response.ok) throw Error('HTTP '+response.status);
    disks = (await response.json()).disks;
  } catch (error) { showToast(error.message); }
  select.add(new Option(t(disks.length ? 'chooseDisk' : 'emptyDisk'), ''));
  for (const d of disks) select.add(new Option(d.model+' · /dev/'+d.name+' · '+(d.size/2**30).toFixed(1)+' GiB', d.identity));
  const rootSlider = document.getElementById('rootSizeSlider');
  const pBox = document.getElementById('partitionSliderBox');
  let selectedDiskGb = 0;

  function updatePartitionPreview() {
    if (!rootSlider || !selectedDiskGb) return;
    const rGb = Number(rootSlider.value);
    const hGb = Math.max(1, selectedDiskGb - rGb);
    const pct = Math.min(95, Math.max(5, (rGb / selectedDiskGb) * 100));
    document.getElementById('barRoot').style.width = pct.toFixed(1) + '%';
    document.getElementById('rootSizeValue').textContent = rGb + ' GiB';
    document.getElementById('homeSizeValue').textContent = hGb + ' GiB';
    document.getElementById('partitionTotalLabel').textContent = 'Total útil: ~' + selectedDiskGb + ' GiB';
    document.getElementById('partitionLimitsNote').textContent =
      'Trava de segurança: mínimo ' + rootSlider.min + ' GiB e máximo ' + rootSlider.max + ' GiB para o sistema (preservando espaço para o Workspace).';
  }
  if (rootSlider) rootSlider.addEventListener('input', updatePartitionPreview);

  function configurePartitionSlider(disk, presetRootGb) {
    if (!rootSlider || !pBox || !disk || !disk.size) {
      selectedDiskGb = 0;
      if (pBox) { pBox.dataset.ready = '0'; pBox.hidden = true; }
      return;
    }
    const usable = Math.max(20, Math.floor(disk.size / 2**30) - 1);
    selectedDiskGb = usable;
    const minRoot = usable >= 64 ? 24 : (usable >= 32 ? 16 : 12);
    const minHome = usable >= 120 ? Math.max(24, Math.floor(usable * 0.15)) : Math.max(8, Math.floor(usable * 0.20));
    const maxRoot = Math.max(minRoot, usable - minHome);
    let defRoot = Math.round(usable * 0.45);
    if (defRoot < minRoot) defRoot = minRoot;
    if (defRoot > maxRoot) defRoot = maxRoot;
    rootSlider.min = String(minRoot);
    rootSlider.max = String(maxRoot);
    rootSlider.value = String(presetRootGb && presetRootGb >= minRoot && presetRootGb <= maxRoot ? presetRootGb : defRoot);
    pBox.dataset.ready = '1';
    updatePartitionPreview();
  }

  function setTarget(identity) {
    select.value = identity;
    const d = disks.find(d => d.identity === identity);
    document.getElementById('targetSummary').textContent = d ? select.selectedOptions[0].textContent : '—';
    document.getElementById('homeDevice').textContent = d?.preserve ? '/dev/'+d.name+'p3' : '';
    document.querySelector('.home-detected').hidden = !d?.preserve;
    document.querySelector('.home-detected .demo-label').hidden = true;
    for (const mode of ['preserve','erase']) {
      const option = document.querySelector('input[name=diskMode][value='+mode+']');
      option.disabled = !d || (mode === 'preserve' && !d.preserve);
      option.checked = !!d && mode === (d.preserve ? 'preserve' : 'erase');
    }
    configurePartitionSlider(d, first.configuration?.disk?.root_gb);
    updateDiskMode(true);
  }
  select.onchange = () => setTarget(select.value);
  setTarget(first.configuration?.disk?.identity || '');
  const messages = {
    'pt-BR': ['Instalação no disco', 'A confirmação inicia a gravação no disco de destino.', 'Instalação concluída', 'O sistema foi instalado no disco. Você pode conferir o resultado antes de ejetar a ISO e reiniciar.', 'Falha na instalação', 'Reiniciar', 'Chave de instalação do laboratório', 'Aguardando resposta do instalador…'],
    'en-US': ['Disk installation', 'Confirmation starts writing to the target disk.', 'Installation complete', 'The system is installed on disk. Review the result before ejecting the ISO and restarting.', 'Installation failed', 'Restart', 'Lab installation key', 'Waiting for installer status…'],
    'es-ES': ['Instalación en disco', 'La confirmación inicia la escritura en el disco de destino.', 'Instalación completada', 'El sistema está instalado en el disco. Revisa el resultado antes de expulsar la ISO y reiniciar.', 'Error de instalación', 'Reiniciar', 'Clave de instalación del laboratorio', 'Esperando al instalador…']
  };
  const msg = index => (messages[locale] || messages['pt-BR'])[index];
  let observed = false;
  function labels() {
    document.getElementById('rebootButton').textContent = msg(5);
    for (const [key, index] of Object.entries({prototypeOnly:0,noDiskChanges:1,completeEyebrow:2,completeTitle:2,completeBody:3})) {
      document.querySelectorAll('[data-i18n="'+key+'"]').forEach(el => { el.textContent = msg(index); });
    }
  }
  const phaseLabels = {
    'pt-BR': ['Verificar os arquivos da mídia','Preparar e formatar as partições','Extrair base.txz','Extrair kernel.txz','Configurando o desktop','Finalizar a instalação'],
    'en-US': ['Verify installation archives','Prepare and format partitions','Extract base.txz','Extract kernel.txz','Configuring the desktop','Finish installation'],
    'es-ES': ['Verificar los archivos','Preparar y formatear las particiones','Extraer base.txz','Extraer kernel.txz','Configurando el escritorio','Finalizar la instalación']
  };
  const markers = ['Verificando base.txz','Preparando partições GPT','Extraindo base.txz','Extraindo kernel.txz','Configurando o desktop','Sincronizando o disco'];
  let phase = 0;
  function progress(status) {
    if (!status.started) return;
    observed = true;
    const finished = status.exit === 0;
    const failed = status.exit != null && !finished;
    const names = phaseLabels[locale] || phaseLabels['pt-BR'];
    markers.forEach((marker, i) => { if ((status.log || '').includes(marker)) phase = Math.max(phase, i); });
    if (step !== (finished ? 8 : 7)) setStep(finished ? 8 : 7);
    labels();
    const panel = document.querySelector(finished ? '[data-panel="8"]' : '[data-panel="7"]');
    const list = document.querySelector('.install-tasks');
    if (finished) panel.querySelector('.complete-view').insertBefore(list,field('rebootButton'));
    list.hidden = false;
    list.setAttribute('aria-label', msg(0));
    list.replaceChildren(...names.map((name, i) => {
      const row = document.createElement('li');
      const icon = document.createElement('span');
      icon.className = 'task-status';
      icon.textContent = finished || i < phase ? '✓' : i === phase ? (failed ? '!' : '◌') : '○';
      row.classList.toggle('done', finished || i < phase);
      row.classList.toggle('active', !finished && i === phase);
      row.append(icon,document.createTextNode(name));
      return row;
    }));
    if (finished) { field('rebootButton').hidden = false; return; }
    const count = names.length;
    field('progressBar').style.width = (100 * phase / count)+'%';
    field('progressPercent').textContent = (phase + 1)+' / '+count;
    field('progressMessage').textContent = failed ? msg(4)+' ('+status.exit+')' : names[phase];
    const log = panel.querySelector('.mock-note');
    log.style.cssText = 'white-space:pre-wrap;max-height:8rem;overflow:auto;text-align:left';
    log.textContent = status.log || msg(7);
    log.scrollTop = log.scrollHeight;
  }
  async function observe() {
    try {
      const res = await fetch('/api/setup/install/status', {cache:'no-store'});
      if (res.ok) {
        const status = await res.json();
        progress(status);
        if (status.started && status.exit != null) return;
      }
    } catch {
      if (observed) field('progressMessage').textContent = msg(7);
    }
    setTimeout(observe, 1500);
  }
  let revision = -1;
  const field = id => document.getElementById(id);
  const value = id => field(id).value.trim();
  function render(state) {
    if (state.revision <= revision) return;
    revision = state.revision;
    const config = state.configuration;
    if (config.language) { locale = config.language.locale; applyLanguage(); }
    if (config.location) syncLocation(config.location.timezone);
    if (config.account) {
      const account = config.account;
      for (const [id,k] of Object.entries({userName:'username',fullName:'full_name',computerName:'hostname',accountUid:'uid',primaryGroup:'primary_group',extraGroups:'extra_groups',loginClass:'login_class',loginShell:'shell',homePath:'home',homeMode:'mode'}))
        field(id).value = account[k] ?? '';
      manualFields.clear();
      for (const [id, prefix] of Object.entries(automaticFields)) {
        if (field(id).value !== prefix + account.username) manualFields.add(id);
      }
      usernameEdited = account.username !== suggestUsername(account.full_name);
      field('keyboard').value = account.keyboard || 'us';
      field('accountLocked').value = account.locked ? 'yes' : 'no';
    }
    if (config.disk) {
      if (select.value !== config.disk.identity) setTarget(config.disk.identity);
      document.querySelector('input[name=diskMode][value='+(config.disk.mode === 'erase' ? 'erase' : 'preserve')+']').checked = true;
      if (config.disk.mode !== 'erase') document.getElementById('keepSystem').checked = config.disk.mode === 'preserve';
      updateDiskMode(false);
    }
    field('licenseAcknowledge').checked = Boolean(config.licenses?.acknowledged);
    if (!observed) setStep(state.index);
    labels();
  }
  render(first);
  observe();
  const stream = new EventSource('/api/setup/events');
  stream.onmessage = event => render(JSON.parse(event.data));
  let pending = false;
  async function submit(route, data) {
    if (pending) return;
    pending = true;
    try {
      const response = await fetch('/api/setup/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if (!response.ok) { const body = await response.json(); throw new Error(typeof body.detail === 'string' ? body.detail : Array.isArray(body.detail) ? body.detail.map(x => x.loc.slice(1).join('.')+' — '+x.msg).join('; ') : 'HTTP '+response.status); }
      render(await response.json());
    } catch (error) { showToast(error.message); } finally { pending = false; }
  }
  field('rebootButton').addEventListener('click', async event => {
    const button = event.currentTarget;
    if (step !== 8 || button.disabled) return;
    button.disabled = true;
    try {
      const headers = {'X-Saci-Confirm':'reboot-installed-system'};
      const response = await fetch('/api/setup/reboot', {method:'POST', headers});
      if (!response.ok) throw new Error((await response.json()).detail || 'HTTP '+response.status);
      button.textContent = {'pt-BR':'Reiniciando…', 'en-US':'Restarting…', 'es-ES':'Reiniciando…'}[locale];
    } catch (error) {
      showToast(error.message);
      button.disabled = false;
    }
  });
  field('backButton').addEventListener('click', event => {
    event.stopImmediatePropagation(); submit('back',{});
  }, true);
  field('nextButton').addEventListener('click', async event => {
    event.stopImmediatePropagation();
    if (step >= 7) return;
    if (step === 6) {
      if (pending || !field('acknowledge').checked || value('confirmationText').toLocaleUpperCase() !== requiredToken()) return;
      pending = true;
      try {
        const current = await fetch('/api/setup/install/status', {cache:'no-store'});
        if (!current.ok) throw new Error('HTTP '+current.status);
        const status = await current.json();
        if (status.started) { progress(status); return; }
        const headers = {'X-Saci-Confirm':'erase-lab-target','Content-Type':'application/json'};
        const result = await fetch('/api/setup/install', {method:'POST', headers,body:JSON.stringify({theme, confirmation:value('confirmationText'), acknowledged:field('acknowledge').checked})});
        if (!result.ok) {
          const body = await result.json();
          throw new Error(typeof body.detail === 'string' ? body.detail : 'HTTP '+result.status);
        }
        progress({started:true,exit:null,log:''});
      } catch (error) { showToast(error.message); }
      finally { pending = false; }
      return;
    }
    if (step === 3 && !validateUser()) return;
    const routes = ['language','welcome','location','account','disk','licenses'];
    const selectedProfiles = [...document.querySelectorAll('input[name="appProfile"]:checked')].map(el => el.value);
    const inputs = [{locale},{app_profiles:selectedProfiles},{timezone:value('timezone')},{
      keyboard:value('keyboard'),password:field('password').value,username:value('userName'),full_name:value('fullName'),hostname:value('computerName'),
      uid:Number(value('accountUid')) || null,primary_group:value('primaryGroup'),
      extra_groups:value('extraGroups'),login_class:value('loginClass'),shell:value('loginShell'),
      home:value('homePath'),mode:value('homeMode'),locked:value('accountLocked')==='yes'
    },{mode:diskMode, name:disks.find(d => d.identity === select.value)?.name, identity:select.value, root_gb: diskMode === 'erase' && field('rootSizeSlider') ? Number(field('rootSizeSlider').value) : null},{acknowledged:field('licenseAcknowledge').checked}];
    submit(routes[step],inputs[step]);
  }, true);
})();

window.addEventListener('load', () => requestAnimationFrame(() => requestAnimationFrame(() =>
  fetch('/api/boot/ready',{method:'POST',headers:{'X-Tribo-Boot':'ready'}}).catch(()=>{}))));

const LICENSE_DOCS = {
  freebsd: {
    title: 'FreeBSD Copyright — BSD 2-Clause License',
    url: 'https://www.freebsd.org/copyright/freebsd-license/',
    body: `Copyright 1992-2026 The FreeBSD Project.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE AUTHOR AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE AUTHOR OR CONTRIBUTORS BE LIABLE FOR ANY
DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

Nota: Os arquivos completos de copyright acompanham o sistema instalado em
/usr/share/doc/ e /COPYRIGHT.`
  },
  packages: {
    title: 'Política de Licenças de Pacotes — FreeBSD Ports & Tribo OS',
    url: 'https://docs.freebsd.org/en/books/porters-handbook/makefiles/#licenses',
    body: `Política de Licenças (FreeBSD Packages / Ports e Tribo OS)

• Cada pacote instalado pelo FreeBSD pkg e cada aplicativo instalado pela Loja
  do Tribo OS mantém sua própria licença original (BSD, MIT, Apache-2.0, GPL,
  LGPL, MPL, entre outras).

• Após a instalação do sistema, você pode consultar a licença individual de
  qualquer pacote com:
    pkg info -l <pacote>
    /usr/local/share/licenses/

• Aplicativos da Loja do Tribo OS incluem o arquivo LICENSE na raiz de cada
  pacote instalado e exibem sua licença na ficha da Loja.

• Endereço oficial de referência (para consulta posterior no navegador):
  https://docs.freebsd.org/en/books/porters-handbook/makefiles/#licenses`
  }
};

function openLicenseModal(key, fallbackUrl, fallbackTitle) {
  const dlg = document.getElementById('licenseDialog');
  if (!dlg) return;
  const doc = LICENSE_DOCS[key] || {
    title: fallbackTitle || 'Referência externa',
    url: fallbackUrl || '',
    body: `Este instalador executa em modo seguro (tela cheia).\n\nPara consultar esta página completa após a instalação, acesse no navegador:\n${fallbackUrl || ''}`
  };
  document.getElementById('licenseDialogTitle').textContent = doc.title;
  document.getElementById('licenseDialogUrl').textContent = doc.url;
  document.getElementById('licenseDialogBody').textContent = doc.body;
  if (!dlg.open) dlg.showModal();
}

const licenseDialogEl = document.getElementById('licenseDialog');
if (licenseDialogEl) {
  document.getElementById('licenseClose')?.addEventListener('click', () => licenseDialogEl.close());
  licenseDialogEl.addEventListener('click', ev => {
    if (ev.target === licenseDialogEl) licenseDialogEl.close();
  });
}

document.addEventListener('click', ev => {
  const link = ev.target.closest('a[data-license-key], a[target="_blank"]');
  if (!link) return;
  ev.preventDefault();
  openLicenseModal(link.dataset.licenseKey || '', link.href, link.textContent.trim());
});

let turns = 0;
document.getElementById('rotateInstaller').onclick = () => {
  turns = (turns+1)%4;
  document.body.dataset.turn = String(turns);
};
if (location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname)) {
  const toggle = document.getElementById('remoteEnabled');
  const info = document.getElementById('remoteInfo');
  async function configureRemote(action) {
    toggle.disabled = true;
    const qr = document.getElementById('remoteQR');
    const image = qr.querySelector('img');
    qr.hidden = true;
    qr.open = false;
    image.removeAttribute('src');
    try {
      const response = await fetch('/api/installer/remote/'+action,{method:'POST',headers:{'X-Tribo-Local':'1'},cache:'no-store'});
      if (!response.ok) throw Error((await response.json()).detail);
      const state = await response.json();
      toggle.checked = state.enabled;
      if (state.enabled && state.qr) {
        image.src = state.qr;
        qr.hidden = false;
      }
      info.textContent = state.enabled ? [...state.urls, 'Login: '+state.login, t('passwordLabel')+': '+state.password, t('certLabel')+' (SHA-256): '+state.sha256].join('\n') : '';
      document.getElementById('remoteControls').hidden = false;
    } catch (error) { toggle.checked = !toggle.checked; info.textContent = error.message; }
    finally { toggle.disabled = false; }
  }
  toggle.onchange = () => configureRemote(toggle.checked ? 'enable' : 'disable');
  configureRemote('status');
} else if (location.protocol === 'https:') {
  document.getElementById('monitorOpen').hidden = true;
}
