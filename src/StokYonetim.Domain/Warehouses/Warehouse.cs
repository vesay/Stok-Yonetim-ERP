using System.Text.RegularExpressions;
using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Warehouses;

public sealed partial class Warehouse : SoftDeletableAggregateRoot<Guid>
{
    public const int CodeMaxLength = 20;
    public const int NameMaxLength = 100;
    public const int AddressMaxLength = 500;

    /// <summary>Depo kodu (örn: MRK, IST-01). Oluşturulduktan sonra değiştirilemez.</summary>
    public string Code { get; private set; } = null!;
    public string Name { get; private set; } = null!;
    public string? Address { get; private set; }
    public bool IsActive { get; private set; }

    private Warehouse() { }

    public static Warehouse Create(string code, string name, string? address = null)
    {
        var warehouse = new Warehouse
        {
            Id = Guid.NewGuid(),
            Code = ValidateCode(code),
            IsActive = true
        };
        warehouse.Update(name, address);
        return warehouse;
    }

    public void Update(string name, string? address)
    {
        Name = Guard.NotEmpty(name, WarehouseErrors.InvalidName, "Depo adı boş olamaz.", NameMaxLength);
        Address = Guard.Optional(address, AddressMaxLength, WarehouseErrors.InvalidAddress,
            $"Depo adresi en fazla {AddressMaxLength} karakter olabilir.");
    }

    public void Activate() => IsActive = true;

    public void Deactivate() => IsActive = false;

    private static string ValidateCode(string code)
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new DomainException(WarehouseErrors.InvalidCode, "Depo kodu boş olamaz.");

        var normalized = code.Trim().ToUpperInvariant();
        if (normalized.Length is < 2 or > CodeMaxLength || !CodeRegex().IsMatch(normalized))
            throw new DomainException(WarehouseErrors.InvalidCode,
                $"Depo kodu 2-{CodeMaxLength} karakter olmalı ve yalnızca harf, rakam veya '-' içermelidir.");

        return normalized;
    }

    [GeneratedRegex("^[A-Z0-9-]+$")]
    private static partial Regex CodeRegex();
}

public static class WarehouseErrors
{
    public const string InvalidCode = "Warehouse.InvalidCode";
    public const string InvalidName = "Warehouse.InvalidName";
    public const string InvalidAddress = "Warehouse.InvalidAddress";
}
