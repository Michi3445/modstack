using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Modstack Setup")]
[assembly: AssemblyDescription("Installiert Modstack, einen Minecraft-Mod-Manager")]
[assembly: AssemblyCompany("Michi3445")]
[assembly: AssemblyProduct("Modstack")]
[assembly: AssemblyCopyright("Persönliches, nicht-kommerzielles Projekt")]

internal static class Theme
{
    internal static readonly Color Back = Color.FromArgb(20, 22, 27);
    internal static readonly Color Panel = Color.FromArgb(28, 31, 38);
    internal static readonly Color Line = Color.FromArgb(52, 58, 70);
    internal static readonly Color Text = Color.FromArgb(232, 236, 241);
    internal static readonly Color Muted = Color.FromArgb(146, 154, 168);
    internal static readonly Color Accent1 = Color.FromArgb(63, 220, 140);
    internal static readonly Color Accent2 = Color.FromArgb(40, 190, 230);
    internal static readonly Color Danger = Color.FromArgb(255, 130, 120);

    internal static GraphicsPath Round(Rectangle r, int radius)
    {
        var path = new GraphicsPath();
        int d = radius * 2;
        path.AddArc(r.X, r.Y, d, d, 180, 90);
        path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        path.CloseFigure();
        return path;
    }
}

// Abgerundeter Knopf: primär mit Farbverlauf, sonst mit Rahmen
internal sealed class RoundButton : Button
{
    internal bool Primary;
    private bool hover;
    internal RoundButton() {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.SupportsTransparentBackColor, true);
        FlatStyle = FlatStyle.Flat; FlatAppearance.BorderSize = 0; Cursor = Cursors.Hand; BackColor = Color.Transparent;
        Font = new Font("Segoe UI Semibold", 10);
    }
    protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { hover = false; Invalidate(); base.OnMouseLeave(e); }
    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Parent != null ? Parent.BackColor : Theme.Back);
        var r = new Rectangle(0, 0, Width - 1, Height - 1);
        using (var path = Theme.Round(r, 9)) {
            if (Primary) {
                using (var brush = new LinearGradientBrush(r, Theme.Accent1, Theme.Accent2, LinearGradientMode.Horizontal)) g.FillPath(brush, path);
                if (hover && Enabled) using (var shine = new SolidBrush(Color.FromArgb(28, 255, 255, 255))) g.FillPath(shine, path);
            } else {
                using (var fill = new SolidBrush(hover && Enabled ? Color.FromArgb(40, 45, 55) : Theme.Panel)) g.FillPath(fill, path);
                using (var pen = new Pen(Theme.Line)) g.DrawPath(pen, path);
            }
            if (!Enabled) using (var dim = new SolidBrush(Color.FromArgb(110, Theme.Back))) g.FillPath(dim, path);
        }
        TextRenderer.DrawText(g, Text, Font, r, Primary ? Color.FromArgb(10, 30, 24) : Theme.Text,
            TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
    }
}

// Schmaler Fortschrittsbalken im Modstack-Verlauf
internal sealed class Bar : Control
{
    private int value = -1;
    private float spin;
    private readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer { Interval = 30 };
    internal Bar() {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
        timer.Tick += (s, e) => { spin = (spin + 0.02f) % 1.4f; Invalidate(); };
    }
    internal int Value { get { return value; } set { this.value = value; timer.Enabled = value < 0 && Visible; Invalidate(); } }
    protected override void OnVisibleChanged(EventArgs e) { timer.Enabled = value < 0 && Visible; base.OnVisibleChanged(e); }
    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Parent.BackColor);
        var track = new Rectangle(0, 0, Width - 1, Height - 1);
        using (var path = Theme.Round(track, Height / 2 - 1)) using (var b = new SolidBrush(Theme.Line)) g.FillPath(b, path);
        int x = 0, w;
        if (value < 0) { w = Width / 3; x = (int)((spin - 0.4f) * Width); }
        else w = (int)(Width * Math.Min(100, value) / 100f);
        if (w < Height) return;
        var fill = Rectangle.Intersect(new Rectangle(x, 0, w, Height - 1), track);
        if (fill.Width < Height) return;
        using (var path = Theme.Round(fill, Height / 2 - 1))
        using (var b = new LinearGradientBrush(new Rectangle(0, 0, Width, Height), Theme.Accent1, Theme.Accent2, LinearGradientMode.Horizontal)) g.FillPath(b, path);
    }
}

internal sealed class Setup : Form
{
    private static readonly string DefaultDestination = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Modstack");
    private string destination;
    private readonly Label status;
    private readonly TextBox folder;
    private readonly RoundButton browse;
    private readonly CheckBox desktop, launch;
    private readonly Bar progress;
    private readonly RoundButton primary, cancel;
    private CancellationTokenSource working;
    private bool installed;

    // Aufruf ohne Fenster: Modstack-Setup.exe /S [/D=Ordner] [/NOSHORTCUT]
    [STAThread]
    private static int Main(string[] args)
    {
        bool silent = false, shortcuts = true;
        string target = DefaultDestination, screenshot = null;
        foreach (string arg in args) {
            if (String.Equals(arg, "/S", StringComparison.OrdinalIgnoreCase)) silent = true;
            else if (String.Equals(arg, "/NOSHORTCUT", StringComparison.OrdinalIgnoreCase)) shortcuts = false;
            else if (arg.StartsWith("/D=", StringComparison.OrdinalIgnoreCase) && arg.Length > 3) target = arg.Substring(3);
            else if (arg.StartsWith("/SCREENSHOT=", StringComparison.OrdinalIgnoreCase)) screenshot = arg.Substring(12);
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
                    string problem = CheckWritable(target);
                    if (problem != null) throw new IOException(problem);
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
            var form = new Setup(target);
            if (screenshot != null) {
                // Nur für die Entwicklung: Fenster als Bild speichern
                form.Shown += (s, e) => {
                    Application.DoEvents();
                    using (var bmp = new Bitmap(form.Width, form.Height)) { form.DrawToBitmap(bmp, new Rectangle(0, 0, form.Width, form.Height)); bmp.Save(screenshot); }
                    form.Close();
                };
            }
            Application.Run(form);
            return 0;
        }
    }

    // Dunkle Titelleiste wie in Modstack (Windows 10 20H1+ / 11, sonst ohne Wirkung)
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        try { int on = 1; DwmSetWindowAttribute(Handle, 20, ref on, 4); } catch {}
    }

    private static Icon AppIcon(int size)
    {
        using (var stream = typeof(Setup).Assembly.GetManifestResourceStream("Modstack.ico")) return new Icon(stream, new Size(size, size));
    }

    private Setup(string target)
    {
        destination = target;
        Text = "Modstack Setup";
        try { Icon = AppIcon(32); } catch {}
        Font = new Font("Segoe UI", 10);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(600, 400);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        BackColor = Theme.Back;
        ForeColor = Theme.Text;
        DoubleBuffered = true;

        // Kopfbereich mit Verlauf, Logo und Version
        var header = new Panel { Location = new Point(0, 0), Size = new Size(600, 112) };
        header.Paint += (s, e) => {
            var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias;
            var r = header.ClientRectangle;
            using (var bg = new LinearGradientBrush(r, Color.FromArgb(22, 54, 46), Color.FromArgb(18, 40, 58), LinearGradientMode.ForwardDiagonal)) g.FillRectangle(bg, r);
            using (var glow = new GraphicsPath()) {
                glow.AddEllipse(-120, -160, 420, 320);
                using (var pb = new PathGradientBrush(glow) { CenterColor = Color.FromArgb(70, Theme.Accent1), SurroundColors = new[] { Color.Transparent } }) g.FillPath(pb, glow);
            }
            using (var line = new LinearGradientBrush(new Rectangle(0, r.Bottom - 2, r.Width, 2), Theme.Accent1, Theme.Accent2, LinearGradientMode.Horizontal)) g.FillRectangle(line, 0, r.Bottom - 2, r.Width, 2);
            try { using (var icon = AppIcon(64)) g.DrawIcon(icon, new Rectangle(28, 24, 64, 64)); } catch {}
            using (var big = new Font("Segoe UI Semibold", 22)) TextRenderer.DrawText(g, "Modstack", big, new Point(104, 22), Theme.Text);
            TextRenderer.DrawText(g, "Version " + InstallPackage.Version + "  ·  Minecraft-Mod-Manager", Font, new Point(108, 64), Color.FromArgb(190, 230, 215));
        };

        var whereLabel = new Label { Text = "Installationsort", Location = new Point(28, 134), AutoSize = true, ForeColor = Theme.Muted, Font = new Font("Segoe UI", 9) };
        folder = new TextBox {
            Text = destination, Location = new Point(28, 158), Size = new Size(430, 30),
            BackColor = Theme.Panel, ForeColor = Theme.Text, BorderStyle = BorderStyle.FixedSingle, Font = new Font("Segoe UI", 10.5f),
        };
        browse = new RoundButton { Text = "Ändern …", Location = new Point(468, 155), Size = new Size(104, 32) };
        browse.Click += ChooseFolder;

        desktop = MakeCheck("Verknüpfung auf dem Desktop", new Point(28, 204), true);
        launch = MakeCheck("Modstack danach starten", new Point(28, 232), true);

        status = new Label {
            Text = "Modstack wird nur für dein Windows-Konto installiert und aktualisiert sich danach selbst.",
            Location = new Point(28, 272), Size = new Size(544, 40), ForeColor = Theme.Muted,
        };
        progress = new Bar { Location = new Point(28, 316), Size = new Size(544, 8), Visible = false };

        primary = new RoundButton { Text = "Installieren", Primary = true, Location = new Point(432, 344), Size = new Size(140, 38) };
        cancel = new RoundButton { Text = "Schließen", Location = new Point(308, 344), Size = new Size(114, 38) };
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
        Controls.AddRange(new Control[] { header, whereLabel, folder, browse, desktop, launch, status, progress, primary, cancel });
        ActiveControl = primary;
    }

    private CheckBox MakeCheck(string text, Point at, bool on)
    {
        return new CheckBox { Text = text, Location = at, AutoSize = true, Checked = on, ForeColor = Theme.Text, FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand };
    }

    // Ordner wählen: Modstack kommt in einen Unterordner "Modstack", außer der Ordner heißt schon so
    private void ChooseFolder(object sender, EventArgs args)
    {
        using (var dialog = new FolderBrowserDialog { Description = "Wo soll Modstack installiert werden?", ShowNewFolderButton = true }) {
            try { dialog.SelectedPath = Path.GetDirectoryName(Path.GetFullPath(folder.Text)); } catch {}
            if (dialog.ShowDialog(this) != DialogResult.OK) return;
            string chosen = dialog.SelectedPath;
            folder.Text = String.Equals(Path.GetFileName(chosen.TrimEnd('\\')), "Modstack", StringComparison.OrdinalIgnoreCase)
                ? chosen : Path.Combine(chosen, "Modstack");
        }
    }

    // Prüft, ob Modstack dort schreiben darf (wichtig für die automatischen Updates)
    private static string CheckWritable(string target)
    {
        string full;
        try { full = Path.GetFullPath(target); } catch { return "Der Installationsort ist ungültig."; }
        if (full.Length < 4) return "Bitte wähle einen Ordner, nicht ein ganzes Laufwerk.";
        string probeDir = Directory.Exists(full) ? full : Path.GetDirectoryName(full);
        while (probeDir != null && !Directory.Exists(probeDir)) probeDir = Path.GetDirectoryName(probeDir);
        if (probeDir == null) return "Das Laufwerk gibt es nicht.";
        try {
            string probe = Path.Combine(probeDir, ".modstack-write-test-" + Guid.NewGuid().ToString("N"));
            File.WriteAllText(probe, "");
            File.Delete(probe);
            return null;
        } catch {
            return "In diesen Ordner darf Modstack nicht schreiben (z. B. \"Programme\"). Wähle einen anderen Ordner, damit Updates funktionieren.";
        }
    }

    private async void InstallOrStart(object sender, EventArgs args)
    {
        if (installed) { StartApp(); return; }
        destination = folder.Text.Trim();
        string problem = CheckWritable(destination);
        if (problem != null) { status.ForeColor = Theme.Danger; status.Text = problem; return; }
        status.ForeColor = Theme.Muted;
        primary.Enabled = browse.Enabled = desktop.Enabled = launch.Enabled = false;
        folder.ReadOnly = true;
        cancel.Text = "Abbrechen";
        progress.Visible = true;
        progress.Value = -1;
        working = new CancellationTokenSource();
        try {
            var updates = new Progress<InstallPackage.Progress>(update => {
                if (working == null || working.IsCancellationRequested) return;
                status.Text = update.Message + (update.Percent >= 0 ? "  " + update.Percent + " %" : "");
                progress.Value = update.Percent;
            });
            await InstallPackage.InstallAsync(destination, updates, working.Token);
            bool shortcut = CreateShortcut(destination, Environment.GetFolderPath(Environment.SpecialFolder.Programs));
            if (desktop.Checked) CreateShortcut(destination, Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
            installed = true;
            progress.Value = 100;
            status.ForeColor = Theme.Accent1;
            status.Text = "Fertig! Modstack " + InstallPackage.Version + " ist installiert." +
                (shortcut ? " Du findest es im Startmenü." : " Die Startmenü-Verknüpfung konnte nicht erstellt werden.");
            primary.Text = "Modstack starten";
            if (launch.Checked) { StartApp(); return; }
        } catch (OperationCanceledException) {
            status.Text = "Installation abgebrochen. Du kannst es erneut versuchen.";
            progress.Visible = false;
        } catch (Exception error) {
            status.ForeColor = Theme.Danger;
            status.Text = error.Message;
            primary.Text = "Erneut versuchen";
            progress.Visible = false;
        } finally {
            if (working != null) working.Dispose();
            working = null;
            cancel.Text = "Schließen";
            cancel.Enabled = true;
            primary.Enabled = true;
            browse.Enabled = desktop.Enabled = launch.Enabled = !installed;
            folder.ReadOnly = installed;
        }
    }

    private void StartApp()
    {
        try {
            Process.Start(new ProcessStartInfo(Path.Combine(destination, "Modstack.exe")) { WorkingDirectory = destination, UseShellExecute = true });
            Close();
        } catch (Exception error) { status.ForeColor = Theme.Danger; status.Text = error.Message; }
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
