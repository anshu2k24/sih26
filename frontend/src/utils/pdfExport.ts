import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { getServerUrl } from "../services/serverConfig";

/**
 * Downloads a report PDF with dual redundancy:
 * 1. Tries the backend ReportLab endpoint for high-resolution vector PDF.
 * 2. If backend is unavailable or fails, falls back to high-resolution client-side canvas capture using jsPDF.
 */
export async function downloadReportPdf(
  reportId: string,
  elementToCapture?: HTMLElement | null
): Promise<void> {
  const serverUrl = getServerUrl();
  
  // 1. Try backend server-rendered PDF
  try {
    const res = await fetch(`${serverUrl}/api/reports/${encodeURIComponent(reportId)}/pdf`);
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${reportId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }
  } catch (err) {
    console.warn("[PDF Export] Backend PDF endpoint unreachable, switching to client-side jsPDF:", err);
  }

  // 2. Client-side fallback using html2canvas + jsPDF
  if (!elementToCapture) {
    // If no DOM element passed, find the active report container
    elementToCapture = document.getElementById("oris-report-printable-content");
  }

  if (elementToCapture) {
    try {
      const canvas = await html2canvas(elementToCapture, {
        scale: 2, // high DPI
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const imgWidth = 210; // A4 mm
      const pageHeight = 297; // A4 mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight, undefined, "FAST");
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight, undefined, "FAST");
        heightLeft -= pageHeight;
      }

      pdf.save(`${reportId}.pdf`);
      return;
    } catch (clientErr) {
      console.error("[PDF Export] Client-side jsPDF capture failed:", clientErr);
    }
  }

  // 3. Fallback: Trigger browser print
  window.print();
}
