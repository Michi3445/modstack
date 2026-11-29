using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Modstack Setup")]
[assembly: AssemblyDescription("Installiert Modstack, einen Minecraft-Mod-Manager")]
[assembly: AssemblyCompany("Michi3445")]
[assembly: AssemblyProduct("Modstack")]
[assembly: AssemblyCopyright("Persönliches, nicht-kommerzielles Projekt")]

internal sealed class Setup : Form
{
    private static readonly string DefaultDestination = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Modstack");
    private readonly string destination;
    private readonly Label note;
    private readonly ProgressBar progress;
    private readonly CheckBox desktop;
    private readonly Button primary;
    private readonly Button cancel;
    private CancellationTokenSource working;
    private bool installed;

    // Aufruf ohne Fenster: Modstack-Setup.exe /S [/D=Ordner] [/NOSHORTCUT]
    [STAThread]
    private static int Main(string[] args)
    {
        bool silent = false, shortcuts = true;
        string target = DefaultDestination;
        foreach (string arg in args) {
            if (String.Equals(arg, "/S", StringComparison.OrdinalIgnoreCase)) silent = true;
            else if (String.Equals(arg, "/NOSHORTCUT", StringComparison.OrdinalIgnoreCase)) shortcuts = false;
            else if (arg.StartsWith("/D=", StringComparison.OrdinalIgnoreCase) && arg.Length > 3) target = arg.Substring(3);
        }
        if (!Environment.Is64BitOperatingSystem) {
            if (!silent) MessageBox.Show("Modstack benötigt Windows mit 64 Bit.", "Modstack Setup", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 2;
        }
        bool first;
        using (var mutex = new Mutex(true, @"Local\Modstack.WindowsSetup", out first)) {
            if (!first) return 3;
            if (silent) {
                try {
                    InstallPackage.InstallAsync(target, new Progress<InstallPackage.Progress>(), CancellationToken.None).GetAwaiter().GetResult();
                    if (shortcuts) CreateShortcut(target, Environment.GetFolderPath(Environment.SpecialFolder.Programs));
                    return 0;
                } catch (Exception error) {
                    Console.Error.WriteLine(error.Message);
                    return 1;
                }
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Setup(target));
            return 0;
        }
    }

    private Setup(string target)
    {
        destination = target;
        Text = "Modstack Setup";
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch {}
        Font = new Font("Segoe UI", 10);
        ClientSize = new Size(540, 250);
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        BackColor = Color.FromArgb(19, 24, 29);
        ForeColor = Color.FromArgb(238, 243, 247);

        var title = new Label {
            Text = "Modstack " + InstallPackage.Version + " installieren", Location = new Point(24, 23),
            AutoSize = true, Font = new Font("Segoe UI Semibold", 19),
        };
        note = new Label {
            Text = "Modstack wird für dein Windows-Konto installiert. Danach aktualisiert es sich selbst.",
            Location = new Point(26, 70), Size = new Size(485, 44),
        };
        desktop = new CheckBox {
            Text = "Verknüpfung auf dem Desktop", Location = new Point(26, 118), AutoSize = true, Checked = true,
        };
        progress = new ProgressBar { Location = new Point(26, 150), Size = new Size(488, 8), Visible = false };
        primary = new Button {
            Text = "Installieren", Location = new Point(355, 192), Size = new Size(159, 36),
            FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(75, 210, 179), ForeColor = Color.FromArgb(15, 29, 24),
        };
        primary.FlatAppearance.BorderSize = 0;
        cancel = new Button {
            Text = "Schließen", Location = new Point(233, 192), Size = new Size(112, 36),
            FlatStyle = FlatStyle.Flat, BackColor = BackColor, ForeColor = ForeColor,
        };
        cancel.FlatAppearance.BorderColor = Color.FromArgb(86, 97, 109);
        primary.Click += InstallOrStart;
        cancel.Click += (sender, args) => Close();
        FormClosing += (sender, args) => {
            if (working == null) return;
            args.Cancel = true;
            working.Cancel();
            cancel.Enabled = false;
        };
        AcceptButton = primary;
        CancelButton = cancel;
        Controls.AddRange(new Control[] { title, note, desktop, progress, primary, cancel });
    }

    private async void InstallOrStart(object sender, EventArgs args)
    {
        if (installed) {
            try {
                Process.Start(new ProcessStartInfo(Path.Combine(destination, "Modstack.exe")) {
                    WorkingDirectory = destination, UseShellExecute = true,
                });
                Close();
            } catch (Exception error) { note.Text = error.Message; }
            return;
        }
        primary.Enabled = false;
        desktop.Enabled = false;
        cancel.Text = "Abbrechen";
        progress.Visible = true;
        working = new CancellationTokenSource();
        try {
            var updates = new Progress<InstallPackage.Progress>(update => {
                if (working == null || working.IsCancellationRequested) return;
                note.Text = update.Message;
                progress.Style = update.Percent < 0 ? ProgressBarStyle.Marquee : ProgressBarStyle.Continuous;
                if (update.Percent >= 0) progress.Value = Math.Min(100, update.Percent);
            });
            await InstallPackage.InstallAsync(destination, updates, working.Token);
            bool shortcut = CreateShortcut(destination, Environment.GetFolderPath(Environment.SpecialFolder.Programs));
            if (desktop.Checked) CreateShortcut(destination, Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
            installed = true;
            primary.Text = "Modstack starten";
            note.Text = "Modstack " + InstallPackage.Version + " ist installiert." +
                (shortcut ? " Du findest es im Startmenü." : " Die Startmenü-Verknüpfung konnte nicht erstellt werden.");
        } catch (OperationCanceledException) {
            note.Text = "Installation abgebrochen. Du kannst es erneut versuchen.";
        } catch (Exception error) {
            note.Text = error.Message;
            primary.Text = "Erneut versuchen";
        } finally {
            working.Dispose();
            working = null;
            progress.Visible = false;
            cancel.Text = "Schließen";
            cancel.Enabled = true;
            primary.Enabled = true;
            desktop.Enabled = !installed;
        }
    }

    internal static bool CreateShortcut(string destination, string folder)
    {
        try {
            if (String.IsNullOrEmpty(folder)) return false;
            Directory.CreateDirectory(folder);
            string exe = Path.Combine(destination, "Modstack.exe");
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic shortcut = shell.CreateShortcut(Path.Combine(folder, "Modstack.lnk"));
            shortcut.TargetPath = exe;
            shortcut.WorkingDirectory = destination;
            shortcut.IconLocation = exe + ",0";
            shortcut.Description = "Modstack";
            shortcut.Save();
            return true;
        } catch { return false; }
    }
}
