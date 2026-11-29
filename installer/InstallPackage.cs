using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

// Offline-Installer: Die Windows-App steckt als ZIP im Setup selbst.
// Es wird nichts aus dem Internet geladen und kein Code nachgeladen.
internal static class InstallPackage
{
    private const string Root = "Modstack-win32-x64";
    private const string Resource = "Modstack-win.zip";
    private const long MiB = 1024 * 1024;
    private static readonly Regex Device = new Regex(@"^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)", RegexOptions.IgnoreCase);

    internal sealed class Progress
    {
        internal readonly string Message;
        internal readonly int Percent;
        internal Progress(string message, int percent = -1) { Message = message; Percent = percent; }
    }

    internal static string Version
    {
        get {
            using (var stream = typeof(InstallPackage).Assembly.GetManifestResourceStream("Modstack.version"))
            using (var reader = new StreamReader(stream)) return reader.ReadToEnd().Trim();
        }
    }

    internal static Task InstallAsync(string destination, IProgress<Progress> progress, CancellationToken cancellation)
    {
        return Task.Run(() => Install(Path.GetFullPath(destination), progress, cancellation), cancellation);
    }

    private static void Install(string destination, IProgress<Progress> progress, CancellationToken cancellation)
    {
        CheckDestination(destination);
        string parent = Path.GetDirectoryName(destination);
        Directory.CreateDirectory(parent);
        string stage = Path.Combine(parent, ".modstack-install-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        bool preserveStage = false;
        try {
            string unpacked = Path.Combine(stage, "unpacked");
            Extract(unpacked, progress, cancellation);
            string next = Path.Combine(unpacked, Root);
            string previous = Path.Combine(stage, "previous");
            cancellation.ThrowIfCancellationRequested();
            progress.Report(new Progress("Richte Modstack ein …"));
            CheckDestination(destination);
            if (Directory.Exists(destination)) Directory.Move(destination, previous);
            try { Directory.Move(next, destination); }
            catch {
                if (Directory.Exists(previous)) {
                    try { Directory.Move(previous, destination); }
                    catch {
                        preserveStage = true;
                        throw new IOException("Die vorige Installation liegt zur Wiederherstellung hier: " + previous);
                    }
                }
                throw;
            }
        } finally {
            if (!preserveStage) {
                try { Directory.Delete(stage, true); }
                catch (IOException) {}
                catch (UnauthorizedAccessException) {}
            }
        }
    }

    private static void Extract(string target, IProgress<Progress> progress, CancellationToken cancellation)
    {
        Directory.CreateDirectory(target);
        string prefix = Path.GetFullPath(target) + Path.DirectorySeparatorChar;
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long expanded = 0;
        using (var stream = typeof(InstallPackage).Assembly.GetManifestResourceStream(Resource))
        using (var archive = new ZipArchive(stream, ZipArchiveMode.Read)) {
            long total = 0;
            foreach (var entry in archive.Entries) total += entry.Length;
            int last = -1;
            foreach (var entry in archive.Entries) {
                cancellation.ThrowIfCancellationRequested();
                string file = entry.FullName.Replace('\\', '/');
                bool directory = file.EndsWith("/", StringComparison.Ordinal);
                string[] parts = file.TrimEnd('/').Split('/');
                if (parts[0] != Root || (parts.Length == 1 && !directory)) throw new IOException("Unerwarteter Ordner im Windows-Paket.");
                foreach (string part in parts) {
                    if (part.Length == 0 || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                        part.EndsWith(".") || part.EndsWith(" ") || Device.IsMatch(part))
                        throw new IOException("Ungültiger Dateiname im Windows-Paket.");
                }
                string output = Path.GetFullPath(Path.Combine(target, Path.Combine(parts)));
                if (!output.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) || !seen.Add(output))
                    throw new IOException("Ungültiger Dateipfad im Windows-Paket.");
                expanded += entry.Length;
                if (expanded > 1200 * MiB) throw new IOException("Das entpackte Windows-Paket ist zu groß.");
                if (directory) Directory.CreateDirectory(output);
                else {
                    Directory.CreateDirectory(Path.GetDirectoryName(output));
                    entry.ExtractToFile(output);
                }
                int percent = total > 0 ? (int)(expanded * 100 / total) : -1;
                if (percent != last) { last = percent; progress.Report(new Progress("Installiere Modstack " + Version + " …", percent)); }
            }
        }
        if (!LooksInstalled(Path.Combine(target, Root))) throw new IOException("Die Windows-App ist unvollständig.");
    }

    private static bool LooksInstalled(string directory)
    {
        return File.Exists(Path.Combine(directory, "Modstack.exe")) && File.Exists(Path.Combine(directory, "resources", "app.asar"));
    }

    private static void CheckDestination(string destination)
    {
        if (File.Exists(destination)) throw new IOException("Der Modstack-Installationsort ist bereits belegt.");
        if (!Directory.Exists(destination)) return;
        if ((File.GetAttributes(destination) & FileAttributes.ReparsePoint) != 0 || !LooksInstalled(destination))
            throw new IOException("Am Installationsort befindet sich bereits ein anderer Ordner.");

        string executable = Path.Combine(destination, "Modstack.exe");
        foreach (Process process in Process.GetProcessesByName("Modstack")) {
            using (process) {
                string running;
                try { running = process.MainModule.FileName; }
                catch (System.ComponentModel.Win32Exception) { continue; }
                catch (InvalidOperationException) { continue; }
                if (String.Equals(running, executable, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Schließe Modstack vollständig, bevor du es installierst.");
            }
        }
    }
}
