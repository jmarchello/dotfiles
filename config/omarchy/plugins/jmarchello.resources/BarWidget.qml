import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui

BarWidget {
  id: root
  moduleName: "jmarchello.resources"

  property real cpuPercent: 0
  property real memPercent: 0
  property real memUsedGiB: 0
  property real memTotalGiB: 0
  property var lastCpu: null

  readonly property bool showLabels: root.bar ? !root.bar.vertical : true
  readonly property real labeledSlot: Style.bar.iconSlot + labelMetrics.advanceWidth + Style.space(4)

  implicitWidth: row.implicitWidth
  implicitHeight: row.implicitHeight

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  TextMetrics {
    id: labelMetrics
    font.family: root.bar ? root.bar.fontFamily : Style.font.family
    font.pixelSize: Style.bar.iconFont
    text: "100%"
  }

  function percentText(value) {
    return Commons.I18n.formatNumber(Math.round(value)) + "%"
  }

  function openMonitor() {
    if (root.bar) root.bar.run("omarchy-launch-or-focus-tui btop")
  }

  function parse(output) {
    const lines = output.split("\n")
    let memTotal = 0
    let memAvailable = 0
    for (const line of lines) {
      const fields = line.trim().split(/\s+/)
      if (fields[0] === "cpu") {
        const values = fields.slice(1).map(Number)
        if (values.length < 4 || values.some(isNaN)) continue
        const idle = values[3] + (values[4] || 0)
        const total = values.reduce((a, b) => a + b, 0)
        if (root.lastCpu) {
          const totalDelta = total - root.lastCpu.total
          const idleDelta = idle - root.lastCpu.idle
          if (totalDelta > 0) root.cpuPercent = Math.max(0, Math.min(100, (1 - idleDelta / totalDelta) * 100))
        }
        root.lastCpu = { total: total, idle: idle }
      } else if (fields[0] === "MemTotal:") {
        memTotal = Number(fields[1]) || 0
      } else if (fields[0] === "MemAvailable:") {
        memAvailable = Number(fields[1]) || 0
      }
    }
    if (memTotal > 0) {
      const used = Math.max(0, memTotal - memAvailable)
      root.memPercent = used / memTotal * 100
      root.memUsedGiB = used / 1048576
      root.memTotalGiB = memTotal / 1048576
    }
  }

  Process {
    id: statsProc
    command: ["sh", "-c", "head -n1 /proc/stat; grep -E '^(MemTotal|MemAvailable):' /proc/meminfo"]
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: root.parse(text)
    }
  }

  Timer {
    interval: 2000
    running: root.visible
    repeat: true
    triggeredOnStart: true
    onTriggered: if (!statsProc.running) statsProc.running = true
  }

  Grid {
    id: row
    flow: root.showLabels ? Grid.LeftToRight : Grid.TopToBottom
    spacing: 0

    BarIconButton {
      bar: root.bar
      text: ""
      slotSize: root.showLabels ? root.labeledSlot : Style.bar.iconSlot
      labelText: root.showLabels ? root.percentText(root.cpuPercent) : ""
      tooltipText: strings.t("tooltip.cpu").arg(Commons.I18n.formatNumber(Math.round(root.cpuPercent)))
      onPressed: root.openMonitor()
    }

    BarIconButton {
      bar: root.bar
      text: "\uefc5"
      slotSize: root.showLabels ? root.labeledSlot : Style.bar.iconSlot
      labelText: root.showLabels ? root.percentText(root.memPercent) : ""
      tooltipText: strings.t("tooltip.memory")
        .arg(Commons.I18n.formatNumber(Math.round(root.memPercent)))
        .arg(Commons.I18n.formatNumber(root.memUsedGiB, 1))
        .arg(Commons.I18n.formatNumber(root.memTotalGiB, 1))
      onPressed: root.openMonitor()
    }
  }
}
