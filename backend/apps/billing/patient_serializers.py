from rest_framework import serializers

from .receipt import ReceiptSerializer

from .models import Invoice, InvoiceLine, Payment


class PatientInvoiceListQuerySerializer(serializers.Serializer):
    page = serializers.IntegerField(min_value=1, default=1)
    page_size = serializers.IntegerField(min_value=1, max_value=100, default=20)


class PatientInvoiceLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceLine
        fields = ("description", "quantity", "unit_price", "line_total")


class PatientPaymentSerializer(serializers.ModelSerializer):
    source = serializers.SerializerMethodField()

    def get_source(self, obj):
        return "PAYOS" if obj.idempotency_key.startswith("payos:") else "MANUAL"

    class Meta:
        model = Payment
        fields = ("source", "method", "amount", "cash_received", "status", "posted_at")


class PatientInvoiceSerializer(serializers.ModelSerializer):
    receipt = ReceiptSerializer(source="*", read_only=True)
    appointment_code = serializers.CharField(source="appointment.public_code", read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    lines = PatientInvoiceLineSerializer(many=True, read_only=True)
    payments = PatientPaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Invoice
        fields = (
            "id_invoice", "receipt", "invoice_number", "appointment_code", "branch_name", "status",
            "currency", "subtotal", "discount", "total", "lines", "payments",
            "issued_at", "paid_at", "created_at",
        )
